/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
import { randomUUID } from 'node:crypto'
import { type Browser, expect, type Page, test } from '@playwright/test'

/** Made up for one test. The addresses of example.com belong to nobody. */
const newPerson = (): Person => ({ email: `${randomUUID()}@example.com`, password: randomUUID() })
interface Person {
  email: string
  password: string
}

const tab = (page: Page, name: string) => page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name })
const eggs = (page: Page, n: number) =>
  page.getByRole('button', { name: `${n} ${n === 1 ? 'egg' : 'eggs'}, type the number` })
const saved = (page: Page) => page.getByRole('status').filter({ hasText: /^All saved/ })

/** Another phone: nothing is shared with the first one but the account. */
const anotherPhone = async (browser: Browser): Promise<Page> => (await browser.newContext()).newPage()

async function makeShed(page: Page, name: string): Promise<void> {
  await page.goto('/')
  await page.getByRole('link', { name: 'Start counting' }).first().click()
  await page.getByRole('textbox', { name: 'What do you call it?' }).fill(name)
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Start counting' })).toBeVisible()
}

async function addEggs(page: Page, n: number): Promise<void> {
  for (let i = 0; i < n; i++) await page.getByRole('button', { name: 'One egg more' }).click()
}

async function saveCount(page: Page, hens: number): Promise<void> {
  await tab(page, 'History').click()
  await page.getByRole('link', { name: /, today$/ }).click()
  await page.getByRole('button', { name: 'Add something for this day' }).click()
  await page.getByRole('radio', { name: 'A count of the hens' }).check()
  await page.getByRole('textbox', { name: 'How many hens?' }).fill(String(hens))
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(page.getByText(`Counted ${hens} hens`)).toBeVisible()
}

async function signUp(page: Page, { email, password }: Person): Promise<void> {
  await tab(page, 'Shed').click()
  await page.getByRole('link', { name: 'Make an account' }).click()
  await page.getByRole('textbox', { name: 'Your name' }).fill('Test person')
  await page.getByRole('textbox', { name: 'Email' }).fill(email)
  await page.getByRole('textbox', { name: 'Password' }).fill(password)
  await page.getByRole('button', { name: 'Make the account' }).click()
  await expect(page.getByText(email)).toBeVisible()
  await expect(saved(page)).toBeVisible()
}

async function signIn(page: Page, { email, password }: Person): Promise<void> {
  await page.goto('/sign-in?next=/today')
  await page.getByRole('textbox', { name: 'Email' }).fill(email)
  await page.getByRole('textbox', { name: 'Password' }).fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
}

test('one account shows the same numbers on two phones', async ({ page, browser }) => {
  const person = newPerson()
  await test.step('records made without an account go into the new account', async () => {
    await makeShed(page, 'Test shed')
    await saveCount(page, 58)
    await tab(page, 'Today').click()
    await addEggs(page, 3)
    await expect(eggs(page, 3)).toBeVisible()
    await signUp(page, person)
  })

  const second = await anotherPhone(browser)
  await test.step('the second phone gets them after signing in', async () => {
    await signIn(second, person)
    await expect(second.getByRole('heading', { level: 1 })).toHaveText(/^58 hens counted/)
    await expect(eggs(second, 3)).toBeVisible()
  })

  await test.step('a change on the second phone reaches the first one', async () => {
    await addEggs(second, 2)
    await expect(eggs(second, 5)).toBeVisible()
    await tab(second, 'Shed').click()
    await expect(saved(second)).toBeVisible()
    await page.reload()
    await tab(page, 'Today').click()
    await expect(eggs(page, 5)).toBeVisible()
  })

  await test.step('a deleted count disappears on the other phone too', async () => {
    await tab(page, 'History').click()
    await page.getByRole('link', { name: /, today$/ }).click()
    await page.getByRole('button', { name: /^Edit: Counted 58 hens/ }).click()
    await page.getByRole('button', { name: 'Delete it' }).click()
    await page.getByRole('button', { name: 'Yes, delete it' }).click()
    // Exact, because the question before deleting repeats these words while it closes.
    await expect(page.getByText('Counted 58 hens', { exact: true })).toBeHidden()
    await tab(page, 'Shed').click()
    await expect(saved(page)).toBeVisible()
    await second.reload()
    await tab(second, 'Today').click()
    await expect(second.getByText('Not counted yet. Count now')).toBeVisible()
    await expect(eggs(second, 5)).toBeVisible()
  })
})

test('changes made without internet arrive later, and only once', async ({ page, browser }) => {
  const person = newPerson()
  await makeShed(page, 'Test shed')
  await signUp(page, person)

  await test.step('without internet everything can still be saved', async () => {
    // The saved copy of the app is switched off here, so its pages are opened once before.
    await tab(page, 'History').click()
    await expect(page.getByRole('link', { name: /, today$/ })).toBeVisible()
    await page.getByRole('link', { name: /, today$/ }).click()
    await tab(page, 'Today').click()
    await expect(eggs(page, 0)).toBeVisible()
    await page.context().setOffline(true)
    await saveCount(page, 41)
    await tab(page, 'Today').click()
    await addEggs(page, 4)
    await expect(page.getByText(/^No internet\. .* safe on this phone and will be sent later\.$/)).toBeVisible()
  })

  await test.step('the answer to the first try gets lost, so the phone sends it all again', async () => {
    let lost = 0
    await page.route('**/api/sheds/*/sync', async (route) => {
      const sends = (route.request().postDataJSON() as { changes: unknown[] }).changes.length > 0
      if (!sends || lost > 0) return route.continue()
      lost++
      // The server did take the changes. Only the phone does not know.
      expect((await route.fetch()).status()).toBe(200)
      await route.abort('connectionreset')
    })
    await page.context().setOffline(false)
    await tab(page, 'Shed').click()
    await expect(saved(page)).toBeVisible({ timeout: 20_000 })
    expect(lost).toBe(1)
  })

  await test.step('the other phone sees them once', async () => {
    const second = await anotherPhone(browser)
    await signIn(second, person)
    await expect(second.getByRole('heading', { level: 1 })).toHaveText(/^41 hens counted/)
    await expect(eggs(second, 4)).toBeVisible()
    await tab(second, 'History').click()
    await second.getByRole('link', { name: /, today$/ }).click()
    await expect(second.getByRole('button', { name: /^Edit: Counted 41 hens/ })).toHaveCount(1)
  })
})

test('signing out takes the records off the phone, and signing in brings them back', async ({ page }) => {
  const person = newPerson()
  await makeShed(page, 'My own shed')
  await signUp(page, person)
  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
  const left = await page.evaluate(async () => {
    const names = (await indexedDB.databases()).map(({ name }) => name!)
    const all: string[] = []
    for (const name of names) {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const open = indexedDB.open(name)
        open.onsuccess = () => resolve(open.result)
        open.onerror = () => reject(open.error!)
      })
      for (const store of db.objectStoreNames) {
        const rows = await new Promise<unknown[]>((resolve, reject) => {
          const get = db.transaction(store).objectStore(store).getAll()
          get.onsuccess = () => resolve(get.result)
          get.onerror = () => reject(get.error!)
        })
        all.push(...rows.map((row) => JSON.stringify(row)))
      }
      db.close()
    }
    return all.join('\n')
  })
  expect(left).not.toContain('My own shed')
  expect(left).not.toContain(person.email)

  await signIn(page, { ...person, password: 'not the password' })
  await expect(page.getByRole('alert')).toBeVisible()
  await signIn(page, person)
  await expect(page.getByText('My own shed')).toBeVisible()
})
