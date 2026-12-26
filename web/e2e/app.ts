/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
import { expect, type Page } from '@playwright/test'

/** Fills in the page for the first shed. It may ask only for a name, or also for the number of hens. */
export async function makeShed(page: Page): Promise<void> {
  await page.goto('/')
  const start = page.getByRole('button', { name: 'Start', exact: true })
  await expect(start).toBeVisible()
  const hens = page.getByRole('textbox', { name: 'How many hens live in it now?' })
  if (await hens.isVisible()) await hens.fill('30')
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
