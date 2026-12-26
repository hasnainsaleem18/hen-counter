import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { data, line, record } from '../testing/data'
import { openApp, setUpScreens } from '../testing/open'

vi.mock('@/data', () => import('../testing/data'))
vi.mock('@/counter', () => import('../testing/counter'))
setUpScreens()

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const day25 = () => data.days['2026-12-25']!

describe('a month', () => {
  it('shows the eggs so far and every day', async () => {
    await openApp('/history')
    expect(screen.getByRole('heading', { name: 'December' })).toBeInTheDocument()
    expect(screen.getByText('1,037').closest('p')).toHaveTextContent('1,037 eggs so far, about 40 a day')
    expect(screen.getByText('Most: 44, on 18 December')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '25 December, 38 eggs' })).toHaveAttribute('href', '/history/2026-12-25')
    expect(screen.getByRole('link', { name: '26 December, 41 eggs, today' })).toBeInTheDocument()
  })

  it('marks days with missing hens and explains the mark', async () => {
    await openApp('/history')
    expect(screen.getByRole('link', { name: '12 December, 37 eggs, some hens not seen' })).toBeInTheDocument()
    expect(screen.getByText('Some hens were not seen that day')).toBeInTheDocument()
  })

  it('goes back and forward, but not into the future', async () => {
    const { user, address } = await openApp('/history')
    expect(button('January 2027')).toBeDisabled()
    expect(screen.queryByRole('link', { name: /27 December/ })).toBeNull()
    await user.click(button('November'))
    await waitFor(() => expect(address()).toBe('/history?month=2026-11'))
    expect(screen.getByRole('heading', { name: 'November' })).toBeInTheDocument()
    await user.click(button('December'))
    expect(await screen.findByRole('heading', { name: 'December' })).toBeInTheDocument()
  })

  it('is clear about an empty month, and its days can still be opened', async () => {
    await openApp('/history?month=2025-12')
    expect(screen.getByRole('heading', { name: 'December 2025' })).toBeInTheDocument()
    expect(screen.getByText('Nothing saved. Tap a day to add what you remember.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '3 December, nothing saved' })).toBeInTheDocument()
    expect(screen.queryByRole('img')).toBeNull()
    expect(screen.queryByText('Some hens were not seen that day')).toBeNull()
  })

  it.each(['2027-01', 'nonsense'])('shows this month for %s', async (month) => {
    await openApp(`/history?month=${month}`)
    expect(screen.getByRole('heading', { name: 'December' })).toBeInTheDocument()
  })
})

describe('a day', () => {
  it('shows the numbers, what was saved and who changed it', async () => {
    await openApp('/history/2026-12-25')
    expect(screen.getByRole('heading', { name: 'Friday 25 December' })).toBeInTheDocument()
    expect(screen.getByText('58').closest('p')).toHaveTextContent('58 hens')
    expect(
      screen
        .getAllByRole('listitem')
        .slice(-3)
        .map((row) => row.textContent),
    ).toEqual([
      '38 eggsSara, 8:05 amEdit',
      'Counted 57, and 1 added by handYou, 7:12 amEdit',
      'Eggs changed from 36 to 38Sara, 9:40 amUndo',
    ])
    expect(screen.getByRole('link', { name: 'Back to December' })).toHaveAttribute('href', '/history?month=2026-12')
  })

  it('changes the eggs', async () => {
    const { user } = await openApp('/history/2026-12-25')
    await user.click(button('Edit the eggs'))
    const box = screen.getByRole('textbox', { name: 'Eggs on this day' })
    await user.clear(box)
    await user.type(box, '40')
    await user.click(button('Save'))
    expect(data.actions.setEggs).toHaveBeenCalledWith('2026-12-25', 40)
  })

  it('changes a record', async () => {
    const { user } = await openApp('/history/2026-12-25')
    await user.click(button('Edit: Counted 57, and 1 added by hand'))
    await user.click(button('One hen less'))
    await user.click(button('Save'))
    expect(data.actions.edit).toHaveBeenCalledWith('r1', 57)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('deletes a record, or says why not', async () => {
    day25().records = [record({ kind: 'new', n: 2 })]
    vi.mocked(data.actions.remove).mockResolvedValueOnce({ ok: false, message: 'Your total would go below zero.' })
    const { user } = await openApp('/history/2026-12-25')
    await user.click(button('Edit: 2 new hens'))
    await user.click(button('Delete it'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Your total would go below zero.')
    await user.click(button('Delete it'))
    expect(data.actions.remove).toHaveBeenLastCalledWith('r1')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('undoes a change once', async () => {
    const { user } = await openApp('/history/2026-12-25')
    await user.click(button('Undo: Eggs changed from 36 to 38'))
    expect(data.actions.undo).toHaveBeenCalledWith('c1')
  })

  it('offers no undo for what was already undone', async () => {
    const first = line({})
    day25().changes = [line({ id: 'c2', before: first.after, after: first.before, undoes: 'c1' }), first]
    await openApp('/history/2026-12-25')
    expect(button('Undo: Eggs changed back from 38 to 36')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Undo: Eggs changed from 36 to 38' })).toBeNull()
  })

  it('adds something that was forgotten', async () => {
    const { user } = await openApp('/history/2026-12-24')
    expect(screen.getByText('Nothing was saved on this day.')).toBeInTheDocument()
    await user.click(button('Add something for this day'))
    const sheet = within(screen.getByRole('dialog'))
    expect(sheet.getAllByRole('radio')).toHaveLength(4)
    await user.click(sheet.getByRole('radio', { name: 'Hens that died' }))
    await user.click(sheet.getByRole('button', { name: 'One hen more' }))
    await user.click(sheet.getByRole('button', { name: 'Add' }))
    expect(data.actions.addFor).toHaveBeenCalledWith('2026-12-24', 'died', 2)
  })

  it('only shows the day to a person who may only look', async () => {
    data.sheds.canEdit = false
    await openApp('/history/2026-12-25')
    expect(screen.getByText('38 eggs')).toBeInTheDocument()
    expect(screen.queryAllByRole('button')).toEqual([])
  })

  it.each(['2026-12-27', '2026-02-30', 'nonsense'])('goes to the month for %s', async (day) => {
    const { address } = await openApp(`/history/${day}`)
    await waitFor(() => expect(address()).toBe('/history'))
  })
})
