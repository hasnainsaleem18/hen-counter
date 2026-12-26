import { cleanup, configure, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, vi } from 'vitest'
import { routes } from '@/app/routes'
import { resetCounter } from './counter'
import { resetData } from './data'

// The first visit to a page loads its file, which takes a while on a busy computer.
configure({ asyncUtilTimeout: 8000 })
vi.setConfig({ testTimeout: 20_000 })

/** What the test browser does not have. */
function fillGaps() {
  const { prototype } = HTMLDialogElement
  prototype.showModal = function () {
    this.setAttribute('open', '')
  }
  prototype.close = function () {
    this.removeAttribute('open')
  }
  Element.prototype.scrollTo = () => {}
  window.scrollTo = () => {}
  HTMLCanvasElement.prototype.getContext = () => null
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
}

/** A phone, or a laptop with room for the side menu. */
export function onScreen(kind: 'phone' | 'laptop') {
  vi.stubGlobal('matchMedia', () => ({
    matches: kind === 'laptop',
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
}

/** Call once at the top of a test file. */
export function setUpScreens() {
  beforeEach(() => {
    fillGaps()
    onScreen('phone')
    resetData()
    resetCounter()
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })
}

/** Opens the app at an address, as a person would. */
export async function openApp(...addresses: string[]) {
  const router = createMemoryRouter(routes, { initialEntries: addresses })
  const user = userEvent.setup()
  render(<RouterProvider router={router} />)
  await screen.findByRole('heading', { level: 1 })
  return { user, router, address: () => router.state.location.pathname + router.state.location.search }
}
