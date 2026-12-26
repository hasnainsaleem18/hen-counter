import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { CountResult } from '@/counter/types'
import { fake, result } from '../testing/counter'
import { data } from '../testing/data'
import { openApp, setUpScreens } from '../testing/open'

vi.mock('@/data', () => import('../testing/data'))
vi.mock('@/counter', () => import('../testing/counter'))
setUpScreens()

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const number = (words: RegExp) => expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(words)

async function openResult(found: CountResult = result()) {
  fake.counter.countFile.mockResolvedValueOnce(found)
  const app = await openApp('/')
  await app.user.upload(
    screen.getByLabelText('Saved video or photo'),
    new File(['x'], 'shed.jpg', { type: 'image/jpeg' }),
  )
  await screen.findByRole('region', { name: /Wide picture/ })
  return app
}

/** The picture is 1000 wide and 300 high for the taps of these tests. */
function tapPicture(x: number, y: number) {
  const surface = document.querySelector('[data-picture]')!
  vi.spyOn(surface, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 1000, 300))
  fireEvent.click(surface, { clientX: x, clientY: y })
}

describe('the number', () => {
  it('stands next to the hens that live here', async () => {
    await openResult()
    number(/^56 of 58 hens seen 2 not seen\. Look in the baskets and behind the drinker\.$/)
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
  })

  it('goes up with hidden hens that the person sees', async () => {
    const { user } = await openResult()
    await user.click(button('One hidden hen more'))
    number(/57 of 58 hens seen 1 not seen/)
    await user.click(button('One hidden hen more'))
    number(/58 of 58 hens seen All your hens are here/)
    await user.click(button('One hidden hen less'))
    number(/^57/)
  })

  it('says when the pictures were not good enough', async () => {
    await openResult(result({ tooFast: true }))
    expect(screen.getByText(/moved too fast in one place/)).toBeInTheDocument()
  })
})

describe('the dots', () => {
  it('can be tapped to say what they are', async () => {
    const { user } = await openResult()
    tapPicture(12, 150)
    const menu = screen.getByRole('group', { name: 'Hen' })
    expect(
      within(menu)
        .getAllByRole('button')
        .map((one) => one.textContent),
    ).toEqual(['Not a hen', 'It is an egg', 'Same hen, already counted'])
    await user.click(within(menu).getByRole('button', { name: 'It is an egg' }))
    number(/^55/)
    expect(screen.getByText('Eggs seen').closest('div')).toHaveTextContent('2')
    expect(screen.queryByRole('group', { name: 'Hen' })).toBeNull()
  })

  it('come where the person sees a hen or an egg', async () => {
    const { user } = await openResult()
    tapPicture(800, 40)
    await user.click(button('Add a hen here'))
    number(/^57/)
    tapPicture(700, 40)
    await user.click(button('Add an egg here'))
    expect(screen.getByText('Eggs seen').closest('div')).toHaveTextContent('2')
  })

  it('close their menu with a tap next to it or with Escape', async () => {
    const { user } = await openResult()
    tapPicture(800, 40)
    tapPicture(300, 250)
    expect(screen.queryByRole('button', { name: 'Add a hen here' })).toBeNull()
    tapPicture(800, 40)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('button', { name: 'Add a hen here' })).toBeNull()
    number(/^56/)
  })

  it('can be reached with the arrow keys', async () => {
    const { user } = await openResult()
    const dots = within(screen.getByRole('group', { name: /from left to right/ })).getAllByRole('button')
    expect(dots.filter((one) => one.tabIndex === 0)).toEqual([dots[0]])
    act(() => dots[0]!.focus())
    await user.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}')
    expect(dots[3]).toHaveFocus()
    expect(dots[3]).toHaveAccessibleName('Hen, not sure')
    await user.keyboard('{Enter}')
    await user.click(button('Yes, it is a hen'))
    expect(screen.getByText('1 hen it was not sure about')).toBeInTheDocument()
  })

  it('keep their size when the picture gets larger', async () => {
    const { user } = await openResult()
    const surface = document.querySelector<HTMLElement>('[data-picture]')!
    expect(button('Smaller picture')).toBeDisabled()
    await user.click(button('Larger picture'))
    expect(Number(surface.style.getPropertyValue('--zoom'))).toBeGreaterThan(1)
    await user.click(button('Smaller picture'))
    expect(surface.style.getPropertyValue('--zoom')).toBe('1')
  })
})

describe('undo', () => {
  it('comes after a change and takes it back', async () => {
    const { user } = await openResult()
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
    await user.click(button('One hidden hen more'))
    await user.click(button('Undo'))
    number(/^56/)
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
  })
})

describe('checking', () => {
  it('asks about each hen it was not sure about, and the number follows', async () => {
    const { user } = await openResult()
    await user.click(button(/2 hens it was not sure about/))
    expect(screen.getByRole('heading', { name: 'Is this a hen?, 1 of 2' })).toHaveFocus()
    await user.click(button('No, not a hen'))
    expect(screen.getByRole('heading', { name: 'Is this a hen?, 2 of 2' })).toHaveFocus()
    await user.click(button('Undo'))
    expect(screen.getByRole('heading', { name: 'Is this a hen?, 1 of 2' })).toBeInTheDocument()
    expect(button('Undo')).toBeDisabled()
    await user.click(button('Same hen, already counted'))
    await user.click(button('Yes, count it'))
    number(/^55/)
    expect(screen.queryByText(/it was not sure about/)).toBeNull()
  })

  it('can be left before the end', async () => {
    const { user } = await openResult()
    await user.click(button(/Check/))
    await user.click(button('Yes, count it'))
    await user.click(button('Skip the rest'))
    expect(screen.getByText('1 hen it was not sure about')).toBeInTheDocument()
    number(/^56/)
  })

  it('asks about eggs in their own words', async () => {
    const found = result()
    found.dots = found.dots.map((dot) => ({ ...dot, sure: dot.kind === 'hen' }))
    const { user } = await openResult(found)
    await user.click(button(/1 egg it was not sure about/))
    expect(screen.getByRole('heading', { name: /Is this an egg\?/ })).toBeInTheDocument()
    await user.click(button('It is a hen'))
    number(/^57/)
  })
})

describe('saving', () => {
  it('saves hens, those added by hand and eggs, and goes to today', async () => {
    const { user, address } = await openResult()
    await user.click(button('One hidden hen more'))
    await user.click(button('Save'))
    expect(data.actions.saveCount).toHaveBeenCalledWith({ hens: 57, byHand: 1, eggs: 1, extra: 0 })
    await waitFor(() => expect(address()).toBe('/today'))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it.each([
    ['Yes, I have 56 hens now', 3],
    ['No, keep my total', 0],
  ])('asks about new hens when there are more than the total: %s', async (answer, extra) => {
    data.today!.total = 53
    const { user, address } = await openResult()
    number(/56 of 53 hens seen 3 more than your total/)
    await user.click(button('Save'))
    expect(screen.getByRole('dialog', { name: '3 more than your total' })).toHaveTextContent('Did you get new hens?')
    expect(data.actions.saveCount).not.toHaveBeenCalled()
    await user.click(button(answer))
    expect(data.actions.saveCount).toHaveBeenCalledWith({ hens: 56, byHand: 0, eggs: 1, extra })
    await waitFor(() => expect(address()).toBe('/today'))
  })

  it('goes back to the result from that question', async () => {
    data.today!.total = 53
    const { user } = await openResult()
    await user.click(button('Save'))
    await user.click(button('Go back'))
    expect(screen.queryByRole('dialog')).toBeNull()
    number(/^56/)
  })

  it('keeps the count and says why when it could not be saved', async () => {
    const full = Object.assign(new Error('The phone could not save this. Free some space.'), { name: 'Readable' })
    vi.mocked(data.actions.saveCount).mockRejectedValueOnce(full)
    const { user } = await openResult()
    await user.click(button('Save'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Free some space')
    number(/^56/)
    expect(button('Save')).toBeEnabled()
  })
})
