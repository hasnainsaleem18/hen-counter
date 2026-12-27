import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { eggs, hens, unsureHens } from '../count/drawn-shed'
import { data } from '../testing/data'
import { openApp, setUpScreens } from '../testing/open'

vi.mock('@/data', () => import('@/screens/testing/data'))
vi.mock('@/counter', () => import('@/screens/testing/counter'))
vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({ needRefresh: [false], offlineReady: [false], updateServiceWorker: async () => {} }),
}))
setUpScreens()

const lessMotion = (wanted: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: wanted && query.includes('reduced-motion'),
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
const open = async () => {
  const app = await openApp('/')
  await screen.findByRole('heading', { level: 1, name: 'Count your hens with your phone' })
  return app
}
beforeEach(() => {
  Object.assign(data.sheds, { sheds: [], current: null })
  data.session.status = 'guest'
})

describe('the front page', () => {
  it('is what a new visitor sees, and leads to the first shed', async () => {
    const { user, address } = await open()
    expect(address()).toBe('/')
    expect(document.title).toBe('Count hens and eggs with your phone, free | Hen counter')
    await user.click(screen.getAllByRole('link', { name: 'Start counting' })[0]!)
    await waitFor(() => expect(address()).toBe('/new-shed'))
  })

  it('leads to signing in', async () => {
    const { user, address } = await open()
    await user.click(screen.getAllByRole('link', { name: 'Sign in' })[0]!)
    await waitFor(() => expect(address()).toBe('/sign-in'))
  })

  it('shows the whole count at once to a person who wants less motion', async () => {
    lessMotion(true)
    await open()
    const shed = screen.getByRole('img', { name: /drawn shed/ })
    expect(shed).toHaveTextContent(`${hens.length + unsureHens.length} hens`)
    expect(shed).toHaveTextContent(`${eggs.length} eggs`)
  })

  it('counts from zero, and again when asked', async () => {
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) => frames.push(frame))
    vi.stubGlobal('cancelAnimationFrame', () => {})
    const { user } = await open()
    const shed = screen.getByRole('img', { name: /drawn shed/ })
    const at = async (time: number, words: RegExp) => {
      frames.pop()!(time)
      await waitFor(() => expect(shed).toHaveTextContent(words))
    }
    expect(shed).toHaveTextContent(/^0 hens/)
    frames.splice(0, frames.length - 1)
    await at(1000, /^0 hens/)
    await at(60_000, /^56 hens2 eggs|^56 hens 2 eggs/)
    await user.click(screen.getByRole('button', { name: 'Show again' }))
    await at(70_000, /^0 hens/)
  })

  it('says plainly that the number can be wrong', async () => {
    await open()
    const question = screen.getByText('Is the number always right?')
    expect(within(question.parentElement!).getByText(/^No\./)).toBeInTheDocument()
  })
})
