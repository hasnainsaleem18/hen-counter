/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
import { test as plain, expect, type Page } from '@playwright/test'

export { expect }

/** Every test also fails when the safety rules in vercel.json block something that the app needs. */
export const test = plain.extend<{ nothingBlocked: void }>({
  nothingBlocked: [
    async ({ context }, use) => {
      const blocked: string[] = []
      context.on('console', (message) => {
        if (/Content Security Policy|Permissions policy/i.test(message.text())) blocked.push(message.text())
      })
      await use()
      expect(blocked).toEqual([])
    },
    { auto: true },
  ],
})

/** From the front page to the first shed. */
export async function makeShed(page: Page): Promise<void> {
  await page.goto('/')
  await page.getByRole('link', { name: 'Start counting' }).first().click()
  const start = page.getByRole('button', { name: 'Start', exact: true })
  await expect(start).toBeVisible()
  await start.click()
  await expect(page.getByRole('button', { name: 'Start counting' })).toBeVisible()
}

/** A photo of the drawn shed of the start page. Never a picture of a real shed. */
export async function drawnPhoto(page: Page): Promise<Buffer> {
  const url = await page.evaluate(async () => {
    const image = new Image()
    image.src = '/shed.svg'
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = 1600
    canvas.height = 1067
    // The left half of the drawing: a wider photo would be cut into pieces like a panorama.
    canvas.getContext('2d')!.drawImage(image, 0, 0, 900, 600, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/png')
  })
  return Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')
}

/** A short video that moves over the drawn shed from left to right, as a person does with the phone. */
export async function drawnVideo(page: Page): Promise<Buffer> {
  const url = await page.evaluate(async () => {
    const image = new Image()
    image.src = '/shed.svg'
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = 960
    canvas.height = 640
    const pen = canvas.getContext('2d')!
    const recorder = new MediaRecorder(canvas.captureStream(15), { mimeType: 'video/webm', videoBitsPerSecond: 4e6 })
    const parts: Blob[] = []
    recorder.ondataavailable = ({ data }) => parts.push(data)
    const ready = new Promise((resolve) => (recorder.onstop = resolve))
    const wide = (image.naturalWidth / image.naturalHeight) * canvas.height
    recorder.start()
    const steps = 45
    for (let i = 0; i <= steps; i++) {
      pen.drawImage(image, -((wide - canvas.width) * i) / steps, 0, wide, canvas.height)
      await new Promise((next) => setTimeout(next, 66))
    }
    recorder.stop()
    await ready
    return new Promise<string>((resolve) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result as string)
      reader.readAsDataURL(new Blob(parts))
    })
  })
  return Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')
}

export async function startCountingVideo(page: Page, video: Buffer): Promise<void> {
  await page
    .getByLabel('Saved video or photo')
    .setInputFiles({ name: 'shed.webm', mimeType: 'video/webm', buffer: video })
}

export async function startCounting(page: Page, photo: Buffer): Promise<void> {
  await page
    .getByLabel('Saved video or photo')
    .setInputFiles({ name: 'shed.png', mimeType: 'image/png', buffer: photo })
}

/** Waits for the result and gives every hen and egg with its place, to compare two counts exactly. */
export async function found(page: Page, timeout: number): Promise<string[]> {
  const dots = page.getByRole('group', { name: 'Hens and eggs, from left to right' })
  await expect(dots).toBeAttached({ timeout })
  return dots
    .getByRole('button')
    .evaluateAll((all) =>
      all.map(
        (dot) =>
          `${dot.getAttribute('aria-label')} ${(dot as HTMLElement).style.left} ${(dot as HTMLElement).style.top}`,
      ),
    )
}

/** Back to the start page, without saving. */
export async function throwAway(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Close' }).click()
  await page.getByRole('button', { name: 'Throw it away' }).click()
  await expect(page.getByRole('button', { name: 'Start counting' })).toBeVisible()
}

/** The large files that are kept on the phone, as "name of the store: file". */
export function bigFiles(page: Page): Promise<string[]> {
  return page.evaluate(async () => {
    const all: string[] = []
    for (const store of await caches.keys())
      for (const { url } of await (await caches.open(store)).keys())
        if (/\.(wasm|onnx)$/.test(new URL(url).pathname)) all.push(`${store}: ${new URL(url).pathname}`)
    return all.sort()
  })
}

/** The service worker has saved the app itself. */
export async function appIsSaved(page: Page): Promise<void> {
  await page.evaluate(() => navigator.serviceWorker.ready)
}
