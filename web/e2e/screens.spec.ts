import { AxeBuilder } from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, makeShed, test } from './app.ts'

async function usable(page: Page, place: string) {
  await page.goto(place)
  await expect(page.getByRole('heading', { level: 1 })).toBeAttached()
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.map(({ id, nodes }) => `${place} ${id}: ${nodes[0]!.html}`)).toEqual([])
}

for (const colorScheme of ['light', 'dark'] as const)
  for (const width of [320, 1280])
    test(`the front page is whole and usable: ${colorScheme}, ${width} wide`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 })
      await page.emulateMedia({ colorScheme })
      await page.goto('/')
      await expect(page.getByRole('heading', { level: 1, name: 'Count your hens with your phone' })).toBeVisible()
      await usable(page, '/')
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      await expect(page.getByRole('img', { name: /drawn shed/ })).toContainText('56')
    })

test('every screen can be used with a screen reader', async ({ page }) => {
  await makeShed(page)
  for (const place of ['/', '/today', '/history', '/shed', '/new-shed', '/sign-in', '/sign-up'])
    await usable(page, place)
})
