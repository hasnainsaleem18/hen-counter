import { createEvent, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Sheet } from './Sheet'

const onClose = vi.fn()

let show: (title: string) => void

beforeEach(() => {
  onClose.mockClear()
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open')
  }
  const sheet = (title: string) => (
    <Sheet title={title} onClose={onClose}>
      <p>How many?</p>
    </Sheet>
  )
  const { rerender } = render(sheet('Eggs today'))
  show = (title) => rerender(sheet(title))
})

describe('a sheet', () => {
  it('has a name, and the focus starts at it', () => {
    expect(screen.getByRole('dialog', { name: 'Eggs today' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Eggs today' })).toHaveFocus()
  })

  it('takes the focus back to its title when it asks something else', () => {
    screen.getByRole('button', { name: 'Close' }).focus()
    show('Delete it?')
    expect(screen.getByRole('heading', { name: 'Delete it?' })).toHaveFocus()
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
