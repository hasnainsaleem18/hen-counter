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

const asViewer = () => {
  const shed = { ...homeShed, role: 'viewer' as const }
  Object.assign(data.sheds, { canEdit: false, current: shed, sheds: [shed] })
  data.people.people = data.people.people!.map((person) => ({ ...person, you: person.name === 'Hamza' }))
}

describe('people', () => {
  it('shows who is in the shed and what they may do', async () => {
    await openApp('/shed')
    expect(screen.getByRole('heading', { level: 1, name: 'Home shed' })).toBeInTheDocument()
    expect(screen.getByText('58 hens, 3 people')).toBeInTheDocument()
    const people = screen.getByRole('heading', { name: 'People' }).closest('section')!
    const rows = within(people).getAllByRole('listitem')
    expect(rows).toHaveLength(3)
    expect(rows[0]).toHaveTextContent('YouOwner')
    expect(rows[1]).toHaveTextContent('SaraCan add and change')
    expect(rows[2]).toHaveTextContent('HamzaCan only look')
  })

  it('invites somebody with a link for WhatsApp', async () => {
    const { user } = await openApp('/shed')
    await user.click(button('Add a person'))
    const link = await screen.findByRole('link', { name: 'Send on WhatsApp' })
    const address = new URL(link.getAttribute('href')!)
    expect(address.origin).toBe('https://wa.me')
    expect(address.searchParams.get('text')).toBe(
      'Join "Home shed" in the hen counter: https://hens.example.com/join/editor-token',
    )
    expect(data.people.invite).toHaveBeenCalledExactlyOnceWith('editor')
  })

  it('makes another link for a person who may only look, and copies it', async () => {
    const { user } = await openApp('/shed')
    await user.click(button('Add a person'))
    await user.click(screen.getByRole('radio', { name: /Can only look/ }))
    await screen.findByRole('link', { name: 'Send on WhatsApp' })
    await user.click(button('Copy the link'))
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument()
    expect(await navigator.clipboard.readText()).toBe('https://hens.example.com/join/viewer-token')
  })

  it('says why there is no link, and tries again', async () => {
    vi.mocked(data.people.invite).mockResolvedValueOnce(refuse('There is no internet.'))
    const { user } = await openApp('/shed')
    await user.click(button('Add a person'))
    expect(await screen.findByRole('alert')).toHaveTextContent('There is no internet.')
    expect(screen.queryByRole('link', { name: 'Send on WhatsApp' })).toBeNull()
    await user.click(button('Try again'))
    expect(await screen.findByRole('link', { name: 'Send on WhatsApp' })).toBeInTheDocument()
  })

  it('changes what a person may do', async () => {
    const { user } = await openApp('/shed')
    await user.click(button('Edit Sara'))
    await user.click(screen.getByRole('radio', { name: /Can only look/ }))
    await user.click(button('Save'))
    expect(data.people.setRole).toHaveBeenCalledWith('u2', 'viewer')
    await closed()
  })

  it('asks before it removes a person', async () => {
    const { user } = await openApp('/shed')
    await user.click(button('Edit Hamza'))
    await user.click(button('Remove from this shed'))
    expect(data.people.remove).not.toHaveBeenCalled()
    expect(dialog().getByText(/Hamza will not see Home shed any more/)).toBeInTheDocument()
    await user.click(button('Remove'))
    expect(data.people.remove).toHaveBeenCalledWith('u3')
    await closed()
  })

  it('lets only the owner change people; others can leave', async () => {
    asViewer()
    const { user } = await openApp('/shed')
    expect(screen.queryByRole('button', { name: /^Edit/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Add a person' })).toBeNull()
    await user.click(button('Leave this shed'))
    await user.click(button('Leave'))
    expect(data.people.remove).toHaveBeenCalledWith('u3')
  })

  it('says that the others are missing without internet', async () => {
    data.people.people = null
    await openApp('/shed')
    expect(screen.getByText(/The other people could not be loaded/)).toBeInTheDocument()
    expect(screen.getByText('You')).toBeInTheDocument()
  })
})

describe('without an account', () => {
  it('says what an account is for instead of showing people', async () => {
    Object.assign(data.session, { status: 'guest', user: null })
    data.sheds.current = { ...homeShed, people: 1, shared: false }
    Object.assign(data.sync, { state: 'local', lastSaved: null })
    await openApp('/shed')
    expect(screen.getByRole('heading', { name: 'Use it with your family' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Make an account' })).toHaveAttribute('href', '/sign-up?next=/shed')
    expect(screen.getByRole('link', { name: 'I have an account' })).toHaveAttribute('href', '/sign-in?next=/shed')
    expect(screen.queryByRole('heading', { name: 'People' })).toBeNull()
    expect(screen.getByText('58 hens')).toBeInTheDocument()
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
    const backup = { name: 'Old shed', records: [record({}), record({ id: 'r9' })] }
    data.readBackup.mockResolvedValueOnce({ ok: true, value: backup })
    const { user } = await openApp('/shed')
    await user.upload(screen.getByLabelText('Bring back a backup'), backupFile())
    expect(await screen.findByText(/The file has 2 records of Old shed\./)).toHaveTextContent(
      'also for the other people',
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

  it('can be downloaded but not replaced by a person who may only look', async () => {
    asViewer()
    await openApp('/shed')
    expect(button('Download a backup')).toBeInTheDocument()
    expect(screen.queryByLabelText('Bring back a backup')).toBeNull()
  })

  it('asks to sign in again when the session is over', async () => {
    data.session.status = 'expired'
    await openApp('/shed')
    expect(screen.getByRole('link', { name: 'Sign in again' })).toHaveAttribute('href', '/sign-in?next=/shed')
  })
})
