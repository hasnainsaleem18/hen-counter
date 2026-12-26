import { drawnVideo, expect, found, makeShed, startCountingVideo, test } from './app.ts'

test('counts a saved video', async ({ page }) => {
  await makeShed(page)
  await startCountingVideo(page, await drawnVideo(page))
  expect((await found(page, 150_000)).length).toBeGreaterThan(0)
})
