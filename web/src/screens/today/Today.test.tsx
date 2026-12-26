import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { fake } from '../testing/counter'
import { data } from '../testing/data'
import { onScreen, openApp, setUpScreens } from '../testing/open'

vi.mock('@/data', () => import('../testing/data'))
vi.mock('@/counter', () => import('../testing/counter'))
setUpScreens()

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const twoMissing = () => Object.assign(data.today!, { missing: 2, lastCount: { ...data.today!.lastCount!, n: 56 } })
const type = async (user: Awaited<ReturnType<typeof openApp>>['user'], label: string, number: string) => {
  const box = screen.getByRole('textbox', { name: label })
  await user.clear(box)
  await user.type(box, number)
}

describe('the hens', () => {
  it('shows how many live here and that all were seen', async () => {
    await openApp('/today')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('58 hens live here')
    expect(screen.getByText('Saturday, 26 December')).toBeInTheDocument()
    expect(screen.getByText('All seen at 7:10 am')).toBeInTheDocument()
    await waitFor(() => expect(document.title).toBe('Today | Hen counter'))
  })

  it('invites to the first count', async () => {
    data.today!.lastCount = null
    await openApp('/today')
    expect(screen.getByRole('link', { name: 'Not counted yet. Count now' })).toHaveAttribute('href', '/')
  })

  it('does not say "all seen" when the missing ones were found later', async () => {
    data.today!.lastCount!.n = 56
    await openApp('/today')
    expect(screen.getByText('No hens missing')).toBeInTheDocument()
  })

  it('lets the total be corrected', async () => {
    const { user } = await openApp('/today')
    await user.click(button('Change how many hens live here'))
    await type(user, 'Hens that live here', '57')
    await user.click(button('Save'))
    expect(data.actions.correctTotal).toHaveBeenCalledWith(57)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('stays open and says why when a change is refused', async () => {
    vi.mocked(data.actions.correctTotal).mockResolvedValueOnce({ ok: false, message: 'That number is too big.' })
    const { user } = await openApp('/today')
    await user.click(button('Change how many hens live here'))
    await user.click(button('Save'))
    expect(await screen.findByRole('alert')).toHaveTextContent('That number is too big.')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })
})

describe('missing hens', () => {
  it('are shown loudly, with where to look', async () => {
    twoMissing()
    await openApp('/today')
    expect(screen.getByRole('heading', { name: '2 hens not seen' })).toBeInTheDocument()
    expect(screen.getByText(/The count at 7:10 am found 56\. Look in the baskets/)).toBeInTheDocument()
    expect(screen.queryByText(/All seen/)).toBeNull()
  })

  it('are all accounted for with one tap', async () => {
    twoMissing()
    const { user } = await openApp('/today')
    await user.click(button('I found them'))
    expect(data.actions.foundHens).toHaveBeenCalledWith(2)
  })

  it('can be counted again at once', async () => {
    twoMissing()
    const { user, address } = await openApp('/today')
    await user.click(button('Count again'))
    await waitFor(() => expect(address()).toBe('/'))
    await waitFor(() => expect(fake.counter.record).toHaveBeenCalled())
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

  it('show the last seven days', async () => {
    await openApp('/today')
    expect(screen.getByRole('img', { name: /^Eggs in the last seven days: Sun 38, .* Sat 41$/ })).toBeInTheDocument()
  })
})

describe('new and dead hens', () => {
  it('adds one new hen unless the person says more', async () => {
    const { user } = await openApp('/today')
    await user.click(button('New hen'))
    await user.click(button('Add 1 hen'))
    expect(data.actions.addHens).toHaveBeenCalledWith(1)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await user.click(button('New hen'))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'One hen more' }))
    await user.click(button('Add 2 hens'))
    expect(data.actions.addHens).toHaveBeenLastCalledWith(2)
  })

  it('writes down a dead hen without a question when none is missing', async () => {
    const { user } = await openApp('/today')
    await user.click(button('A hen died'))
    expect(screen.queryByRole('radio')).toBeNull()
    await user.click(button('Save'))
    expect(data.actions.hensDied).toHaveBeenCalledWith(1, 0)
  })

  it('asks whether the dead hen was one of the missing ones', async () => {
    twoMissing()
    const { user } = await openApp('/today')
    await user.click(button('A hen died'))
    expect(screen.getByRole('group', { name: 'Was it one of the 2 hens not seen?' })).toBeInTheDocument()
    expect(button('Save')).toBeDisabled()
    await user.click(screen.getByRole('radio', { name: 'Yes' }))
    await user.click(button('Save'))
    expect(data.actions.hensDied).toHaveBeenCalledWith(1, 1)
  })

  it('asks how many of several dead hens were among the missing ones', async () => {
    twoMissing()
    const { user } = await openApp('/today')
    await user.click(button('A hen died'))
    await type(user, 'How many died?', '3')
    await user.click(button('One hen not seen less'))
    await user.click(button('Save'))
    expect(data.actions.hensDied).toHaveBeenCalledWith(3, 1)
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

  it('tries again when changes were not taken', async () => {
    Object.assign(data.sync, { state: 'problem', waiting: 1 })
    const { user } = await openApp('/today')
    expect(screen.getByText(/^Not everything could be sent\. 1 change is safe/)).toBeInTheDocument()
    await user.click(button('Try again'))
    expect(data.sync.syncNow).toHaveBeenCalled()
  })

  it('tells a person that they were removed from the shed', async () => {
    data.sync.state = 'problem'
    data.sheds.canEdit = false
    const { user } = await openApp('/today')
    expect(screen.getByText('You cannot open Home shed any more. The owner removed you.')).toBeInTheDocument()
    await user.click(button('Take it off this phone'))
    expect(data.sync.syncNow).toHaveBeenCalled()
  })
})

describe('a person who may only look', () => {
  it('sees every number and no way to change one, said once', async () => {
    twoMissing()
    data.sheds.canEdit = false
    data.sheds.current = { ...data.sheds.current!, role: 'viewer' }
    await openApp('/today')
    expect(screen.getByRole('heading', { name: '2 hens not seen' })).toBeInTheDocument()
    expect(screen.getByText('41')).toBeInTheDocument()
    expect(screen.queryAllByRole('button')).toEqual([])
    expect(screen.getAllByText(/You can look at everything/)).toHaveLength(1)
  })
})

describe('on a laptop', () => {
  it('shows the month and the last changes next to today', async () => {
    onScreen('laptop')
    await openApp('/today')
    expect(screen.getByRole('heading', { level: 1, name: 'Home shed' })).toBeInTheDocument()
    expect(screen.getByText('Saturday, 26 December. All saved, 2 minutes ago.')).toBeInTheDocument()
    expect(screen.getByText('eggs in December so far, about 40 a day')).toBeInTheDocument()
    const changes = screen.getByRole('heading', { name: 'Who changed what' }).closest('section')!
    expect(
      within(changes)
        .getAllByRole('listitem')
        .map((line) => line.textContent),
    ).toEqual([
      '41 eggsSara, 8:20 am',
      'Counted 58 hensYou, 7:10 am',
      'Eggs changed from 36 to 38Sara, yesterday 9:40 am',
      '38 eggsSara, yesterday 8:05 am',
      'Counted 57, and 1 added by handYou, yesterday 7:12 am',
    ])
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
