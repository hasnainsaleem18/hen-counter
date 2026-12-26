import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { data, record } from '../testing/data'
import { openApp, setUpScreens } from '../testing/open'

vi.mock('@/data', () => import('../testing/data'))
vi.mock('@/counter', () => import('../testing/counter'))
setUpScreens()

const button = (name: string | RegExp) => screen.getByRole('button', { name })

describe('a month', () => {
  it('shows the eggs so far and every day', async () => {
    await openApp('/history')
    expect(screen.getByRole('heading', { name: 'December' })).toBeInTheDocument()
    expect(screen.getByText('1,037').closest('p')).toHaveTextContent('1,037 eggs so far, about 40 a day')
    expect(screen.getByRole('link', { name: '25 December, 38 eggs' })).toHaveAttribute('href', '/history/2026-12-25')
    expect(screen.getByRole('link', { name: '26 December, 41 eggs, today' })).toBeInTheDocument()
  })

  it('lists hens and eggs of every day with something saved, the latest first', async () => {
    data.months['2026-11']!.days[23] = { day: '2026-12-24', hens: 1, eggs: null }
    data.months['2026-11']!.days[22] = { day: '2026-12-23', hens: null, eggs: null }
    await openApp('/history')
    const list = screen.getByRole('heading', { name: 'Day by day' }).closest('section')!
    const rows = within(list).getAllByRole('link')
    expect(rows.slice(0, 4).map((row) => row.getAttribute('aria-label'))).toEqual([
      'Today, 58 hens, 41 eggs',
      'Yesterday, 58 hens, 38 eggs',
      'Thursday 24, 1 hen, no eggs saved',
      'Tuesday 22, hens not counted, 42 eggs',
    ])
    expect(rows[2]).toHaveTextContent('Thursday 241 hen– eggs')
    expect(rows[2]).toHaveAttribute('href', '/history/2026-12-24')
  })

  it('does not call a day without eggs "0 eggs"', async () => {
    data.months['2026-11']!.days[23] = { day: '2026-12-24', hens: 58, eggs: null }
    data.months['2026-11']!.days[22] = { day: '2026-12-23', hens: 58, eggs: 0 }
    await openApp('/history')
    expect(screen.getByRole('link', { name: '24 December, no eggs saved' })).toHaveTextContent('24–')
    expect(screen.getByRole('link', { name: '23 December, 0 eggs' })).toHaveTextContent('230')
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
    expect(screen.queryByRole('heading', { name: 'Day by day' })).toBeNull()
    expect(screen.getByRole('link', { name: '3 December, nothing saved' })).toBeInTheDocument()
  })

  it.each(['2027-01', 'nonsense'])('shows this month for %s', async (month) => {
    await openApp(`/history?month=${month}`)
    expect(screen.getByRole('heading', { name: 'December' })).toBeInTheDocument()
  })
})

describe('a day', () => {
  it('shows the numbers, and what was saved with its time', async () => {
    await openApp('/history/2026-12-25')
    expect(screen.getByRole('heading', { name: 'Friday 25 December' })).toBeInTheDocument()
    expect(screen.getByText('58').closest('p')).toHaveTextContent('58 hens')
    expect(screen.getByText('38').closest('p')).toHaveTextContent('38 eggs')
    const saved = screen.getByRole('heading', { name: 'What was saved' }).closest('section')!
    expect(
      within(saved)
        .getAllByRole('listitem')
        .map((row) => row.textContent),
    ).toEqual(['38 eggs8:05 amEdit', 'Counted 57, and 1 added by hand7:12 amEdit'])
    expect(screen.getByRole('link', { name: 'Back to December' })).toHaveAttribute('href', '/history?month=2026-12')
  })

  it('does not call a day without a count "0 hens", or one without eggs "0 eggs"', async () => {
    await openApp('/history/2026-12-24')
    expect(screen.getByText('Hens not counted')).toBeInTheDocument()
    expect(screen.getByText('No eggs saved')).toBeInTheDocument()
    for (const dash of screen.getAllByText('–')) expect(dash).toHaveAttribute('aria-hidden', 'true')
    expect(screen.queryByText('0')).toBeNull()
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

  it('changes a count', async () => {
    const { user } = await openApp('/history/2026-12-25')
    await user.click(button('Edit: Counted 57, and 1 added by hand, 7:12 am'))
    await user.click(button('One hen less'))
    await user.click(button('Save'))
    expect(data.actions.edit).toHaveBeenCalledWith('r1', 57)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('deletes a count only after asking once more', async () => {
    const { user } = await openApp('/history/2026-12-25')
    await user.click(button(/^Edit: Counted/))
    await user.click(button('Delete it'))
    const question = screen.getByRole('dialog', { name: 'Delete this count?' })
    expect(question).toHaveTextContent('Counted 57, and 1 added by hand, at 7:12 am. You cannot get it back.')
    expect(screen.getByRole('heading', { name: 'Delete this count?' })).toHaveFocus()
    expect(data.actions.remove).not.toHaveBeenCalled()
    await user.click(button('Yes, delete it'))
    expect(data.actions.remove).toHaveBeenCalledWith('r1')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.getByRole('heading', { name: 'What was saved' })).toHaveFocus()
  })

  it('keeps a count when the person changes their mind', async () => {
    const { user } = await openApp('/history/2026-12-25')
    await user.click(button(/^Edit: Counted/))
    await user.click(button('Delete it'))
    await user.click(button('No, keep it'))
    expect(screen.getByRole('dialog', { name: 'Hens counted' })).toBeInTheDocument()
    expect(data.actions.remove).not.toHaveBeenCalled()
  })

  it('stays open and says why when a count could not be deleted', async () => {
    vi.mocked(data.actions.remove).mockResolvedValueOnce({ ok: false, message: 'The phone could not save this.' })
    const { user } = await openApp('/history/2026-12-25')
    await user.click(button(/^Edit: Counted/))
    await user.click(button('Delete it'))
    await user.click(button('Yes, delete it'))
    expect(await screen.findByRole('alert')).toHaveTextContent('The phone could not save this.')
    await user.click(button('No, keep it'))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('tells two counts of the same day apart', async () => {
    const day = data.days['2026-12-25']!
    day.counts = [record({}), record({ id: 'r9', at: new Date('2026-12-25T18:30').getTime() })]
    await openApp('/history/2026-12-25')
    expect(button('Edit: Counted 58 hens, 7:12 am')).toBeInTheDocument()
    expect(button('Edit: Counted 58 hens, 6:30 pm')).toBeInTheDocument()
  })

  it('adds something that was forgotten', async () => {
    const { user } = await openApp('/history/2026-12-24')
    expect(screen.getByText('Nothing was saved on this day.')).toBeInTheDocument()
    await user.click(button('Add something for this day'))
    const sheet = within(screen.getByRole('dialog'))
    expect(sheet.getAllByRole('radio')).toHaveLength(2)
    await user.click(sheet.getByRole('radio', { name: 'A count of the hens' }))
    await user.click(sheet.getByRole('button', { name: 'One hen more' }))
    await user.click(sheet.getByRole('button', { name: 'Add' }))
    expect(data.actions.addFor).toHaveBeenCalledWith('2026-12-24', 'count', 2)
  })

  it.each(['2026-12-27', '2026-02-30', 'nonsense'])('goes to the month for %s', async (day) => {
    const { address } = await openApp(`/history/${day}`)
    await waitFor(() => expect(address()).toBe('/history'))
  })
})
