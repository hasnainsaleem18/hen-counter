import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { fake } from '../testing/counter'
import { data } from '../testing/data'
import { onScreen, openApp, setUpScreens } from '../testing/open'

vi.mock('@/data', () => import('../testing/data'))
vi.mock('@/counter', () => import('../testing/counter'))
setUpScreens()

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const at = (time: string) => new Date(time).getTime()
const type = async (user: Awaited<ReturnType<typeof openApp>>['user'], label: string, number: string) => {
  const box = screen.getByRole('textbox', { name: label })
  await user.clear(box)
  await user.type(box, number)
}

describe('the last count', () => {
  it('is the large number, with when it was', async () => {
    await openApp('/today')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^58 hens counted at 7:10 am$/)
    expect(screen.getByText('Saturday, 26 December')).toBeInTheDocument()
    await waitFor(() => expect(document.title).toBe('Today | Hen counter'))
  })

  it.each([
    ['2026-12-25T18:05', 57, '57 hens counted yesterday at 6:05 pm'],
    ['2026-12-12T07:10', 1, '1 hen counted on 12 December'],
  ])('stays when it was on an earlier day: %s', async (time, n, words) => {
    data.today!.lastCount = { n, at: at(time), byHand: 0 }
    await openApp('/today')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(words)
  })

  it('can be made again at once', async () => {
    const { user, address } = await openApp('/today')
    await user.click(button('Count again'))
    await waitFor(() => expect(address()).toBe('/'))
    await waitFor(() => expect(fake.counter.record).toHaveBeenCalled())
  })

  it('has an invitation in its place when there is none', async () => {
    data.today!.lastCount = null
    await openApp('/today')
    expect(screen.getByRole('heading', { level: 1, name: 'Today' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Not counted yet. Count now' })).toHaveAttribute('href', '/')
    expect(screen.queryByRole('button', { name: 'Count again' })).toBeNull()
  })
})

describe('eggs', () => {
  it('go up and down by one', async () => {
    const { user } = await openApp('/today')
    expect(screen.getByText('3 more than yesterday')).toBeInTheDocument()
    await user.click(button('One egg more'))
    expect(data.actions.addEggs).toHaveBeenLastCalledWith(1)
    await user.click(button('One egg less'))
    expect(data.actions.addEggs).toHaveBeenLastCalledWith(-1)
  })

  it('can be typed', async () => {
    const { user } = await openApp('/today')
    await user.click(button('41 eggs, type the number'))
    await type(user, 'Eggs today', '44')
    await user.keyboard('{Enter}')
    expect(data.actions.setEggs).toHaveBeenCalledWith('2026-12-26', 44)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('stay open and say why when they could not be saved', async () => {
    const full = Object.assign(new Error('The phone could not save this. Free some space.'), { name: 'Readable' })
    vi.mocked(data.actions.setEggs).mockRejectedValueOnce(full)
    const { user } = await openApp('/today')
    await user.click(button('41 eggs, type the number'))
    await user.click(button('Save'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Free some space.')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('are said in the right number', async () => {
    data.today!.eggs = 1
    await openApp('/today')
    expect(button('1 egg, type the number')).toBeInTheDocument()
  })

  it('never go below nothing', async () => {
    data.today!.eggs = 0
    await openApp('/today')
    expect(button('One egg less')).toBeDisabled()
  })
})

describe('where the records are', () => {
  it('says that nothing is lost without internet', async () => {
    Object.assign(data.sync, { state: 'offline', waiting: 2 })
    await openApp('/today')
    expect(
      screen.getByText('No internet. 2 changes are safe on this phone and will be sent later.'),
    ).toBeInTheDocument()
  })

  it('says nothing when all is well', async () => {
    await openApp('/today')
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('asks to sign in again when the session is over', async () => {
    data.session.status = 'expired'
    await openApp('/today')
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/sign-in?next=/today')
  })

  it('says that a shed left the account before it leaves the phone', async () => {
    data.sync.state = 'gone'
    const { user } = await openApp('/today')
    expect(screen.getByText(/^This shed is not in your account any more\./)).toBeInTheDocument()
    expect(data.sync.syncNow).not.toHaveBeenCalled()
    await user.click(button('Take it off this phone'))
    expect(data.sync.syncNow).toHaveBeenCalled()
  })

  it('tries again when changes were not taken', async () => {
    Object.assign(data.sync, { state: 'problem', waiting: 1 })
    const { user } = await openApp('/today')
    expect(screen.getByText(/^Not everything could be sent\. 1 change is safe/)).toBeInTheDocument()
    await user.click(button('Try again'))
    expect(data.sync.syncNow).toHaveBeenCalled()
  })
})

describe('on a laptop', () => {
  it('shows the month next to today', async () => {
    onScreen('laptop')
    await openApp('/today')
    expect(screen.getByRole('heading', { level: 1, name: 'Home shed' })).toBeInTheDocument()
    expect(screen.getByText('Saturday, 26 December. All saved, 2 minutes ago.')).toBeInTheDocument()
    expect(screen.getByText('hens counted at 7:10 am')).toBeInTheDocument()
    expect(screen.getByText('eggs in December so far, about 40 a day')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '25 December, 38 eggs' })).toBeInTheDocument()
  })

  it('counts a saved video at once', async () => {
    onScreen('laptop')
    const { user, address } = await openApp('/today')
    const video = new File(['x'], 'shed.mp4', { type: 'video/mp4' })
    await user.upload(screen.getByLabelText('Count from a saved video'), video)
    await waitFor(() => expect(address()).toBe('/'))
    await waitFor(() => expect(fake.counter.countFile).toHaveBeenCalledWith(video, expect.anything()))
  })
})
