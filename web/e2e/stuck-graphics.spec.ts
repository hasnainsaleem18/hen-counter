import { expect, test, type BrowserContext } from '@playwright/test'
import { appIsSaved, bigFiles, drawnPhoto, found, makeShed, startCounting, throwAway } from './app.ts'

/** The longest limit is 45 seconds. After it the processor still has to load and count. */
const LIMIT_AND_COUNTING = 120_000

/** Runs `code` in the counting worker before anything else, on the page and in what the service worker saves. */
async function inWorker(context: BrowserContext, code: string): Promise<void> {
  await context.route(/\/assets\/detector\.worker-.*\.js$/, async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, body: `${code};${await response.text()}` })
  })
}

const chip = (requestAdapter: string) =>
  `Object.defineProperty(navigator, 'gpu', { value: { requestAdapter: ${requestAdapter} } })`
const never = 'new Promise(() => {})'
/** What the first of these tests found. The two engine files must find exactly the same. */
let same: string[] | undefined

for (const [what, code, engine] of [
  ['the question for a chip', chip(`() => ${never}`), /threaded-[^/]*\.wasm$/],
  [
    'the first try',
    // The small sum of graphics.ts gets its answer. The engine then asks for a chip again and hangs.
    `const anything = new Proxy(() => {}, {
      get: (_, name) =>
        name === 'then' ? undefined : name === 'getMappedRange' ? () => new Uint32Array([42]).buffer : anything,
      apply: () => anything,
    });
    let asked = 0;
    ${chip(`async () => ({
      limits: {},
      features: new Set(),
      requestDevice: () => (asked++ ? ${never} : Promise.resolve(anything)),
    })`)}`,
    /threaded\.jsep-[^/]*\.wasm$/,
  ],
] as const) {
  test(`counts when ${what} gets no answer, and without internet too`, async ({ page, context }) => {
    const problems: string[] = []
    page.on('pageerror', (problem) => problems.push(String(problem)))
    await inWorker(context, code)
    await makeShed(page)
    const photo = await drawnPhoto(page)
    await startCounting(page, photo)
    const online = await found(page, LIMIT_AND_COUNTING)
    expect(online.length).toBeGreaterThan(0)
    expect(online).toEqual((same ??= online))
    // The engine that is on the phone already does it. No second one is loaded.
    const saved = [expect.stringMatching(engine), 'hen-model: /model/hens.onnx']
    expect(await bigFiles(page)).toEqual(saved)
    await appIsSaved(page)
    await throwAway(page)

    await context.setOffline(true)
    await page.reload()
    await startCounting(page, photo)
    expect(await found(page, LIMIT_AND_COUNTING)).toEqual(online)
    expect(await bigFiles(page)).toEqual(saved)
    expect(problems).toEqual([])
  })
}

test('counts a later picture that hangs again, in the first visit and without internet', async ({ page, context }) => {
  // A chip that works cannot be pretended. So the worker only says that it uses one, and is silent after that.
  await inWorker(
    context,
    `if (self.name === 'counter') addEventListener('message', (event) => {
      if (!self.hangs) return void (self.hangs = event.data.kind === 'find' && event.data.look.size === 1280)
      event.stopImmediatePropagation()
      postMessage({ kind: 'graphics', limit: 3000 })
    })`,
  )
  await makeShed(page)
  const photo = await drawnPhoto(page)
  await startCounting(page, photo)
  const online = await found(page, LIMIT_AND_COUNTING)
  await appIsSaved(page)
  await throwAway(page)

  await context.setOffline(true)
  const newWorker = page.waitForEvent('worker', (worker) => worker.url().includes('detector.worker'))
  await startCounting(page, photo)
  await newWorker
  expect(await found(page, LIMIT_AND_COUNTING)).toEqual(online)
})

test('Cancel works at once while the chip hangs', async ({ page, context }) => {
  await inWorker(context, chip(`() => ${never}`))
  await makeShed(page)
  await startCounting(page, await drawnPhoto(page))
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByRole('button', { name: 'Start counting' })).toBeVisible({ timeout: 1000 })
})
