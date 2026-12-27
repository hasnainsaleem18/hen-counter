import { expect, test } from './app.ts'

/** What search engines and other sites read. They look at the page as it was sent, before the app starts. */
test('search engines find out what this is', async ({ page, request }) => {
  const sent = await (await request.get('/')).text()
  await page.route('**/*.js', (route) => route.abort())
  await page.setContent(sent)
  await expect(page).toHaveTitle(/hen counter.*free/i)
  const words = await page.locator('meta[name=description]').getAttribute('content')
  expect(words!.length).toBeGreaterThan(80)
  expect(words!.length).toBeLessThan(200)
  const address = await page.locator('link[rel=canonical]').getAttribute('href')

  const facts = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!)
  expect(facts['@graph'].map((thing: { url: string }) => thing.url)).toEqual([address, address])

  expect(await (await request.get('/robots.txt')).text()).toContain(`Sitemap: ${address}sitemap.xml`)
  expect(await (await request.get('/sitemap.xml')).text()).toContain(`<loc>${address}</loc>`)

  // Google asks for this file again and again. Without it the site is no longer ours in Search Console.
  const proof = 'googlec01ea27af0f5d14c.html'
  expect(await (await request.get(`/${proof}`)).text()).toBe(`google-site-verification: ${proof}`)

  const picture = await page.locator('meta[property="og:image"]').getAttribute('content')
  const answer = await request.get(picture!.replace(address!, '/'))
  expect(answer.headers()['content-type']).toBe('image/png')
})
