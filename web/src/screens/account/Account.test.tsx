import { screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { arrive, data, homeShed, you } from '../testing/data'
import { openApp, setUpScreens } from '../testing/open'

vi.mock('@/data', () => import('../testing/data'))
vi.mock('@/counter', () => import('../testing/counter'))
setUpScreens()
beforeEach(() => void Object.assign(data.session, { status: 'guest', user: null }))

const button = (name: string) => screen.getByRole('button', { name })
type User = Awaited<ReturnType<typeof openApp>>['user']
const signIn = async (user: User) => {
  await user.type(screen.getByLabelText('Email'), 'bilal@example.com')
  await user.type(screen.getByLabelText('Password'), 'brown hens')
  await user.click(button('Sign in'))
}

const signedIn = () =>
  arrive(() => {
    data.session = { ...data.session, status: 'signed-in', user: you }
  })

describe('sign in', () => {
  it('waits for the sheds of the account, so that nobody is asked to set up a new one', async () => {
    Object.assign(data.sheds, { sheds: [], current: null })
    const { user, address } = await openApp('/sign-in')
    await signIn(user)
    expect(address()).toBe('/sign-in')
    expect(button('Sign in')).toBeDisabled()
    await arrive(() => {
      data.session = { ...data.session, status: 'signed-in', user: you }
      data.sheds = { ...data.sheds, sheds: [homeShed], current: homeShed }
    })
    await waitFor(() => expect(address()).toBe('/'))
  })

  it('fills in the email when the session is over', async () => {
    data.session.status = 'loading'
    await openApp('/sign-in')
    await arrive(() => {
      data.session = { ...data.session, status: 'expired', user: you }
    })
    expect(screen.getByLabelText('Email')).toHaveValue('bilal@example.com')
  })

  it('goes back to where the person came from', async () => {
    const { user, address } = await openApp('/sign-in?next=/shed')
    await signIn(user)
    expect(data.session.signIn).toHaveBeenCalledWith('bilal@example.com', 'brown hens')
    await signedIn()
    await waitFor(() => expect(address()).toBe('/shed'))
  })

  it.each(['https://bad.example.com', '//bad.example.com', '/\\bad.example.com', 'javascript:alert(1)'])(
    'never leads to another site: %s',
    async (next) => {
      const { user, address } = await openApp(`/sign-in?next=${encodeURIComponent(next)}`)
      await signIn(user)
      await signedIn()
      await waitFor(() => expect(address()).toBe('/'))
    },
  )

  it('says once when the password is wrong', async () => {
    const message = 'The email or the password is not right.'
    vi.mocked(data.session.signIn).mockResolvedValueOnce({ ok: false, message, fields: { email: message } })
    const { user, address } = await openApp('/sign-in')
    await signIn(user)
    expect(await screen.findAllByText(message)).toHaveLength(1)
    expect(address()).toBe('/sign-in')
  })

  it('shows the password when asked', async () => {
    const { user } = await openApp('/sign-in')
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password')
    await user.click(button('Show the password'))
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'text')
  })

  it('can be skipped, and says what that means', async () => {
    await openApp('/sign-in')
    expect(screen.getByRole('link', { name: 'Count without an account' })).toHaveAttribute('href', '/')
    expect(screen.getByText('Your records then stay only on this phone.')).toBeInTheDocument()
  })

  it('takes the way back along to the page for a new account', async () => {
    await openApp('/sign-in?next=/history/2026-12-25')
    expect(screen.getByRole('link', { name: 'Make a new account' })).toHaveAttribute(
      'href',
      '/sign-up?next=%2Fhistory%2F2026-12-25',
    )
  })
})

describe('a new account', () => {
  it('is made, and the records of this phone come along', async () => {
    const { user, address } = await openApp('/sign-up?next=/shed')
    expect(screen.getByText('What you saved on this phone comes with you.')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Your name'), 'Bilal')
    await user.type(screen.getByLabelText('Email'), 'bilal@example.com')
    await user.type(screen.getByLabelText('Password'), 'brown hens')
    await user.click(button('Make the account'))
    expect(data.session.signUp).toHaveBeenCalledWith('Bilal', 'bilal@example.com', 'brown hens')
    await signedIn()
    await waitFor(() => expect(address()).toBe('/shed'))
  })

  it('shows what is wrong next to the field', async () => {
    const message = 'There is already an account with this email.'
    vi.mocked(data.session.signUp).mockResolvedValueOnce({ ok: false, message, fields: { email: message } })
    const { user } = await openApp('/sign-up')
    await user.type(screen.getByLabelText('Your name'), 'Bilal')
    await user.type(screen.getByLabelText('Email'), 'bilal@example.com')
    await user.type(screen.getByLabelText('Password'), 'brown hens')
    await user.click(button('Make the account'))
    expect(await screen.findAllByText(message)).toHaveLength(1)
    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription(message)
    expect(screen.getByLabelText('Email')).toBeInvalid()
  })
})

describe('a forgotten password', () => {
  it('has no way in when the server cannot send mail', async () => {
    const { address } = await openApp('/forgot')
    await waitFor(() => expect(address()).toBe('/sign-in'))
    expect(screen.queryByRole('link', { name: 'Forgot your password?' })).toBeNull()
  })

  it('sends a link when the server can', async () => {
    data.session.canResetPassword = true
    const { user } = await openApp('/sign-in')
    await user.click(screen.getByRole('link', { name: 'Forgot your password?' }))
    await user.type(await screen.findByLabelText('Email'), 'bilal@example.com')
    await user.click(await screen.findByRole('button', { name: 'Send the link' }))
    expect(data.session.forgotPassword).toHaveBeenCalledWith('bilal@example.com')
    expect(await screen.findByText(/the link is on its way/)).toBeInTheDocument()
    expect(button('Send it again')).toBeInTheDocument()
  })

  it('takes a new password from the link in the mail', async () => {
    const { user, address } = await openApp('/reset?token=t1&email=bilal%40example.com')
    await user.type(screen.getByLabelText('New password'), 'white hens')
    await user.click(button('Save the password'))
    expect(data.session.resetPassword).toHaveBeenCalledWith('t1', 'bilal@example.com', 'white hens')
    await waitFor(() => expect(address()).toBe('/sign-in'))
  })

  it('does not open without a whole link', async () => {
    const { address } = await openApp('/reset?token=t1')
    await waitFor(() => expect(address()).toBe('/sign-in'))
  })
})
