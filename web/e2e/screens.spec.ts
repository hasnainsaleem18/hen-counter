import { AxeBuilder } from '@axe-core/playwright'
import { expect, makeShed, test } from './app.ts'

test('every screen can be used with a screen reader', async ({ page }) => {
  await makeShed(page)
  for (const place of ['/', '/today', '/history', '/shed', '/new-shed', '/sign-in', '/sign-up']) {
    await page.goto(place)
    await expect(page.getByRole('heading', { level: 1 })).toBeAttached()
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(violations.map(({ id, nodes }) => `${place} ${id}: ${nodes[0]!.html}`)).toEqual([])
  }
})
