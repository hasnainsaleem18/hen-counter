import { screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { arrive, data, homeShed, record } from '../testing/data'
import { openApp, setUpScreens } from '../testing/open'

vi.mock('@/data', () => import('../testing/data'))
vi.mock('@/counter', () => import('../testing/counter'))
setUpScreens()

const start = () => screen.getByRole('button', { name: 'Start' })
const backupFile = () => new File(['{}'], 'hens.json', { type: 'application/json' })

describe('the first shed', () => {
  beforeEach(() => {
    Object.assign(data.session, { status: 'guest', user: null })
    Object.assign(data.sheds, { sheds: [], current: null })
  })
  const shedArrives = (name: string) =>
    arrive(() => {
      const shed = { ...homeShed, id: 's2', name }
      data.sheds = { ...data.sheds, sheds: [shed], current: shed }
    })

  it('is made with a name, then the person can count', async () => {
    const { user, address } = await openApp('/new-shed')
    expect(screen.getByRole('textbox', { name: 'What do you call it?' })).toHaveValue('Home shed')
    expect(screen.getByText('Give it a name, then you can count.')).toBeInTheDocument()
    await user.click(start())
    expect(data.sheds.create).toHaveBeenCalledWith('Home shed')
    // It is made, but the app does not show it yet. Leaving now would lead straight back here.
    expect(address()).toBe('/new-shed')
    expect(start()).toBeDisabled()
    await shedArrives('Home shed')
    await waitFor(() => expect(address()).toBe('/'))
    expect(await screen.findByRole('button', { name: 'Start counting' })).toBeInTheDocument()
  })

  it('waits until it is known whether there is a shed', async () => {
    data.sheds.loading = true
    await openApp('/new-shed')
    expect(screen.queryByRole('button', { name: 'Start' })).toBeNull()
    await arrive(() => {
      data.sheds = { ...data.sheds, loading: false, sheds: [homeShed], current: homeShed }
    })
    expect(screen.getByRole('heading', { level: 1, name: 'Another shed' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'What do you call it?' })).toHaveValue('')
  })

  it('asks for a name', async () => {
    const { user } = await openApp('/new-shed')
    await user.clear(screen.getByRole('textbox', { name: 'What do you call it?' }))
    await user.click(start())
    expect(screen.getByText('Give it a name.')).toBeInTheDocument()
    expect(data.sheds.create).not.toHaveBeenCalled()
  })

  it('takes the records of a backup along', async () => {
    const backup = { name: 'Back shed', records: [record({}), record({ id: 'r9' })] }
    data.readBackup.mockResolvedValueOnce({ ok: true, value: backup })
    const { user, address } = await openApp('/new-shed')
    await user.upload(screen.getByLabelText('Choose the backup file'), backupFile())
    expect(await screen.findByRole('heading', { name: '2 records found' })).toBeInTheDocument()
    await user.click(start())
    expect(data.sheds.create).toHaveBeenCalledWith('Back shed')
    await waitFor(() => expect(data.bringBack).toHaveBeenCalledWith('s2', backup))
    await shedArrives('Back shed')
    await waitFor(() => expect(address()).toBe('/'))
  })

  it('says when the file is not a backup', async () => {
    data.readBackup.mockResolvedValueOnce({ ok: false, message: 'This file is not a backup of the hen counter.' })
    const { user } = await openApp('/new-shed')
    await user.upload(screen.getByLabelText('Choose the backup file'), backupFile())
    expect(await screen.findByRole('alert')).toHaveTextContent('This file is not a backup of the hen counter.')
    expect(start()).toBeEnabled()
  })

  it('lets a person sign in who has an account', async () => {
    await openApp('/new-shed')
    expect(screen.getByRole('link', { name: 'I have an account' })).toHaveAttribute('href', '/sign-in')
  })
})

describe('a second shed', () => {
  it('starts without a name and leads back', async () => {
    await openApp('/new-shed')
    expect(screen.getByRole('heading', { level: 1, name: 'Another shed' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'What do you call it?' })).toHaveValue('')
    expect(screen.getByRole('link', { name: 'Go back' })).toHaveAttribute('href', '/shed')
  })
})
