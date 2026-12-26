import { expect, test } from '@playwright/test'
import { appIsSaved, bigFiles, drawnPhoto, found, makeShed, startCounting, throwAway } from './app.ts'

const COUNTING = 60_000

test('counts without internet after one visit, also after opening the app again', async ({ page, context }) => {
  await makeShed(page)
  const photo = await drawnPhoto(page)
  await startCounting(page, photo)
  const online = await found(page, COUNTING)
  expect(online.length).toBeGreaterThan(0)
  await appIsSaved(page)
  // Each large file once, and only in the store that the counter looks after.
  const saved = [expect.stringMatching(/^hen-model: .*threaded-[^/]*\.wasm$/), 'hen-model: /model/hens.onnx']
  expect(await bigFiles(page)).toEqual(saved)
  await throwAway(page)

  await context.setOffline(true)
  await startCounting(page, photo)
  expect(await found(page, COUNTING)).toEqual(online)
  await throwAway(page)

  await page.reload()
  await startCounting(page, photo)
  expect(await found(page, COUNTING)).toEqual(online)
  expect(await bigFiles(page)).toEqual(saved)
})
