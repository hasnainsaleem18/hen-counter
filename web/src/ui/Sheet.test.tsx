import { cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Sheet } from './Sheet'

const onClose = vi.fn()

beforeEach(() => {
  onClose.mockClear()
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open')
  }
  render(
    <Sheet title="Change the total" onClose={onClose}>
      <p>How many?</p>
    </Sheet>,
  )
})
afterEach(cleanup)

describe('a sheet', () => {
  it('has a name, and the focus starts at it', () => {
    expect(screen.getByRole('dialog', { name: 'Change the total' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Change the total' })).toHaveFocus()
  })

  it('closes with its button', async () => {
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('closes with a tap next to it, not with one inside', () => {
    fireEvent.click(screen.getByText('How many?'))
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('dialog'))
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('closes with Escape, and leaves it to the page to take it away', () => {
    const dialog = screen.getByRole('dialog')
    const cancel = createEvent('cancel', dialog, { cancelable: true })
    fireEvent(dialog, cancel)
    expect(cancel.defaultPrevented).toBe(true)
    expect(onClose).toHaveBeenCalledOnce()
  })
})
