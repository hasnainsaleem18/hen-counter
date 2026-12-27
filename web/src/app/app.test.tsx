import { screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { data } from '@/screens/testing/data'
import { onScreen, openApp, setUpScreens } from '@/screens/testing/open'

vi.mock('@/data', () => import('@/screens/testing/data'))
vi.mock('@/counter', () => import('@/screens/testing/counter'))
vi.mock('virtual:pwa-register/react', () => ({ useRegisterSW: vi.fn() }))
setUpScreens()

const update = vi.fn(async () => {})
const newVersion = (waits: boolean) =>
  vi.mocked(useRegisterSW).mockReturnValue({
    needRefresh: [waits, () => {}],
    offlineReady: [false, () => {}],
    updateServiceWorker: update,
  })
beforeEach(() => {
  update.mockClear()
  newVersion(false)
})

describe('finding the way', () => {
  it.each(['/', '/today', '/history', '/shed'])('sets up a shed first: %s', async (address) => {
    Object.assign(data.sheds, { sheds: [], current: null })
    const app = await openApp(address)
    await waitFor(() => expect(app.address()).toBe('/new-shed'))
    expect(await screen.findByRole('heading', { level: 1, name: 'Your shed' })).toBeInTheDocument()
  })

  it('waits for the sheds instead of asking for a new one', async () => {
    Object.assign(data.sheds, { sheds: [], current: null, loading: true })
    const { address } = await openApp('/today')
    expect(address()).toBe('/today')
  })

  it('names the page and moves the focus to its heading', async () => {
    const { user } = await openApp('/')
    expect(document.body).toHaveFocus()
    await user.click(screen.getByRole('link', { name: 'History' }))
    const heading = await screen.findByRole('heading', { level: 1, name: /December|History/ })
    // The focus moves just after the heading is drawn.
    await waitFor(() => expect(heading).toHaveFocus())
    await waitFor(() => expect(document.title).toMatch(/ \| Hen counter$/))
    expect(screen.getByRole('link', { name: 'History' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Count' })).not.toHaveAttribute('aria-current')
  })

  it('has the same menu on a laptop', async () => {
    onScreen('laptop')
    await openApp('/shed')
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /^(Count|Today|History|Shed)$/ })).toHaveLength(4)
  })

  it('leads back from an address without a page', async () => {
    const { user, address } = await openApp('/nothing/here')
    expect(screen.getByRole('heading', { level: 1, name: 'Nothing here' })).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Go to the start' }))
    expect(address()).toBe('/')
  })
})

describe('when a page breaks', () => {
  // React writes the error of the page to the console as well.
  beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => {}))
  const breakWith = (error: Error) =>
    Object.defineProperty(data, 'today', {
      get: () => {
        throw error
      },
    })

  it('says what to do and hides the technical words', async () => {
    breakWith(new TypeError('x is undefined'))
    await openApp('/today')
    expect(screen.getByRole('heading', { level: 1, name: 'This page stopped' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Load the page again.')
    expect(screen.queryByText(/undefined/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Load again' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Go to the start' })).toBeInTheDocument()
  })

  it('shows words that are meant for the person', async () => {
    breakWith(Object.assign(new Error('This phone has no space left.'), { name: 'Readable' }))
    await openApp('/today')
    expect(screen.getByRole('alert')).toHaveTextContent('This phone has no space left.')
  })
})

describe('a new version', () => {
  it('is offered quietly and used when asked', async () => {
    newVersion(true)
    const { user } = await openApp('/today')
    expect(screen.getByText('New version.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Update' }))
    expect(update).toHaveBeenCalledOnce()
  })

  it('is not mentioned when there is none', async () => {
    await openApp('/today')
    expect(screen.queryByText('New version.')).toBeNull()
  })

  it('never disturbs recording', async () => {
    newVersion(true)
    const { user } = await openApp('/')
    expect(screen.getByText('New version.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Start counting' }))
    await waitFor(() => expect(screen.queryByText('New version.')).toBeNull())
  })
})
