import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { arrive, data, homeShed, record } from '../testing/data'
import { openApp, setUpScreens } from '../testing/open'

vi.mock('@/data', () => import('../testing/data'))
vi.mock('@/counter', () => import('../testing/counter'))
setUpScreens()

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const dialog = () => within(screen.getByRole('dialog'))
const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
const refuse = (message: string) => ({ ok: false as const, message })
const signedOut = () =>
  arrive(() => {
    data.session = { ...data.session, status: 'guest', user: null }
    data.sheds = { ...data.sheds, sheds: [], current: null }
  })
const backupFile = () => new File(['{}'], 'hens.json', { type: 'application/json' })

describe('without an account', () => {
  it('says what an account is for', async () => {
    Object.assign(data.session, { status: 'guest', user: null })
    data.sheds.current = { ...homeShed, shared: false }
    Object.assign(data.sync, { state: 'local', lastSaved: null })
    await openApp('/shed')
    expect(screen.getByRole('heading', { name: 'Keep your records safe' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Make an account' })).toHaveAttribute('href', '/sign-up?next=/shed')
    expect(screen.getByRole('link', { name: 'I have an account' })).toHaveAttribute('href', '/sign-in?next=/shed')
    expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull()
    // Said once, where the account is offered.
    expect(screen.getAllByText(/only on this phone/)).toHaveLength(1)
    expect(button('Download a backup')).toBeInTheDocument()
  })
})

describe('the account', () => {
  it('says who is signed in', async () => {
    await openApp('/shed')
    expect(screen.getByRole('heading', { level: 1, name: 'Home shed' })).toBeInTheDocument()
    const account = screen.getByRole('heading', { name: 'Your account' }).closest('section')!
    expect(within(account).getByText('bilal@example.com')).toBeInTheDocument()
    expect(within(account).getByRole('button', { name: 'Sign out' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Make an account' })).toBeNull()
  })
})

describe('the code', () => {
  it('can be found by everybody who uses the app, as the licence asks', async () => {
    await openApp('/shed')
    expect(screen.getByRole('link', { name: 'See the code' })).toHaveAttribute(
      'href',
      'https://github.com/hasnainsaleem18/hen-counter',
    )
  })
})

describe('signing out', () => {
  it('asks, then goes to the sign in page', async () => {
    const { user, address } = await openApp('/shed')
    await user.click(button('Sign out'))
    expect(data.session.signOut).not.toHaveBeenCalled()
    await user.click(dialog().getByRole('button', { name: 'Sign out' }))
    expect(data.session.signOut).toHaveBeenCalledWith(false)
    await signedOut()
    await waitFor(() => expect(address()).toBe('/sign-in'))
  })

  it('warns when something was not sent, and only goes on when told to', async () => {
    vi.mocked(data.session.signOut).mockResolvedValueOnce(refuse('2 changes were not sent yet.'))
    const { user, address } = await openApp('/shed')
    await user.click(button('Sign out'))
    await user.click(dialog().getByRole('button', { name: 'Sign out' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('2 changes were not sent yet.')
    expect(address()).toBe('/shed')
    await user.click(button('Sign out anyway'))
    expect(data.session.signOut).toHaveBeenLastCalledWith(true)
    await signedOut()
    await waitFor(() => expect(address()).toBe('/sign-in'))
  })
})

describe('the sheds', () => {
  it('gives the shed another name', async () => {
    const { user } = await openApp('/shed')
    await user.click(button('Change'))
    const name = screen.getByRole('textbox', { name: 'What do you call it?' })
    await user.clear(name)
    expect(button('Save')).toBeDisabled()
    await user.type(name, 'Big shed ')
    await user.click(button('Save'))
    expect(data.sheds.rename).toHaveBeenCalledWith('s1', 'Big shed')
    await closed()
  })

  it('opens another shed', async () => {
    data.sheds.sheds = [homeShed, { ...homeShed, id: 's2', name: 'Hill shed' }]
    const { user } = await openApp('/shed')
    await user.click(button('Change'))
    await user.click(screen.getByRole('radio', { name: 'Hill shed' }))
    await user.click(button('Open Hill shed'))
    expect(data.sheds.choose).toHaveBeenCalledWith('s2')
    await closed()
  })

  it('leads to a new one', async () => {
    await openApp('/shed')
    expect(screen.getByRole('link', { name: 'Add another shed' })).toHaveAttribute('href', '/new-shed')
  })
})

describe('the records', () => {
  it('says where they are', async () => {
    await openApp('/shed')
    expect(screen.getByRole('status')).toHaveTextContent('All saved, 2 minutes ago.')
  })

  it('downloads a backup', async () => {
    const address = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:backup')
    const clicked = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      expect(this.download).toBe('hens-2026-12-26.json')
    })
    const { user } = await openApp('/shed')
    await user.click(button('Download a backup'))
    await waitFor(() => expect(clicked).toHaveBeenCalledOnce())
    expect(data.makeBackup).toHaveBeenCalledWith('s1')
    address.mockRestore()
    clicked.mockRestore()
  })

  it('asks before a backup takes the place of everything', async () => {
    const backup = { name: 'Back shed', records: [record({}), record({ id: 'r9' })] }
    data.readBackup.mockResolvedValueOnce({ ok: true, value: backup })
    const { user } = await openApp('/shed')
    await user.upload(screen.getByLabelText('Bring back a backup'), backupFile())
    expect(await screen.findByText(/The file has 2 records of Back shed\./)).toHaveTextContent(
      'They take the place of everything that is in Home shed now.',
    )
    expect(data.bringBack).not.toHaveBeenCalled()
    await user.click(button('Replace my records'))
    expect(data.bringBack).toHaveBeenCalledWith('s1', backup)
    expect(await screen.findByText('Your records are back.')).toBeInTheDocument()
  })

  it('says when a file is not a backup', async () => {
    data.readBackup.mockResolvedValueOnce(refuse('This file is not a backup of the hen counter.'))
    const { user } = await openApp('/shed')
    await user.upload(screen.getByLabelText('Bring back a backup'), backupFile())
    expect(await screen.findByRole('alert')).toHaveTextContent('This file is not a backup of the hen counter.')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('asks to sign in again when the session is over', async () => {
    data.session.status = 'expired'
    await openApp('/shed')
    expect(screen.getByRole('link', { name: 'Sign in again' })).toHaveAttribute('href', '/sign-in?next=/shed')
  })
})
