import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { arrive, data, homeShed } from '../testing/data'
import { openApp, setUpScreens } from '../testing/open'

vi.mock('@/data', () => import('../testing/data'))
vi.mock('@/counter', () => import('../testing/counter'))
setUpScreens()

describe('the link of an invitation', () => {
  it('waits for the shed, so that nobody is asked to set up a new one', async () => {
    Object.assign(data.sheds, { sheds: [], current: null })
    const { user, address } = await openApp('/join/abc')
    await user.click(await screen.findByRole('button', { name: 'Join' }))
    await waitFor(() => expect(data.sheds.choose).toHaveBeenCalledWith('s1'))
    expect(address()).toBe('/join/abc')
    await arrive(() => {
      data.sheds = { ...data.sheds, sheds: [homeShed], current: homeShed }
    })
    await waitFor(() => expect(address()).toBe('/today'))
  })

  it('says who invites to what, and joins', async () => {
    const { user, address } = await openApp('/join/abc')
    expect(await screen.findByRole('heading', { level: 1, name: 'Home shed' })).toBeInTheDocument()
    await waitFor(() => expect(document.title).toBe('Join Home shed | Hen counter'))
    expect(screen.getByText('Sara invites you.')).toBeInTheDocument()
    expect(screen.getByText('You can count the hens, add eggs and change numbers.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Join' }))
    expect(data.acceptInvite).toHaveBeenCalledWith('abc')
    await waitFor(() => expect(address()).toBe('/today'))
    expect(data.sheds.choose).toHaveBeenCalledWith('s1')
  })

  it('asks for an account first and comes back here', async () => {
    Object.assign(data.session, { status: 'guest', user: null })
    await openApp('/join/abc')
    expect(await screen.findByRole('link', { name: 'Make an account' })).toHaveAttribute(
      'href',
      '/sign-up?next=%2Fjoin%2Fabc',
    )
    expect(screen.getByRole('link', { name: 'I have an account' })).toHaveAttribute(
      'href',
      '/sign-in?next=%2Fjoin%2Fabc',
    )
    expect(screen.queryByRole('button', { name: 'Join' })).toBeNull()
  })

  it('says why a link does not work, and can try again', async () => {
    data.lookUpInvite.mockResolvedValueOnce({ ok: false, message: 'This link was used already.' })
    const { user } = await openApp('/join/abc')
    expect(await screen.findByRole('alert')).toHaveTextContent('This link was used already.')
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Home shed' })).toBeInTheDocument()
  })

  it('stays when joining is refused', async () => {
    data.acceptInvite.mockResolvedValueOnce({ ok: false, message: 'This link is too old.' })
    const { user, address } = await openApp('/join/abc')
    await user.click(await screen.findByRole('button', { name: 'Join' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('This link is too old.')
    expect(address()).toBe('/join/abc')
  })
})
