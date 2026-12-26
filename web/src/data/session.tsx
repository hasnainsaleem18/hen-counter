import { useLiveQuery } from 'dexie-react-hooks'
import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from 'react'
import { signIn, signOut, signUp } from './account.ts'
import type { PhoneState, StoredShed } from './db.ts'
import { orReadable, outcome } from './errors.ts'
import { phone } from './phone.ts'
import { allSheds, countWaiting } from './sheds.ts'
import type { SessionApi } from './types.ts'

const { db, api, sync } = phone

interface PhoneData {
  /** undefined until the phone was read. */
  state: PhoneState | undefined
  sheds: StoredShed[]
  current: StoredShed | null
  /** Changes that the account does not have yet. Read here, so that a page that opens knows it from the start. */
  waiting: number
  canResetPassword: boolean
}

const PhoneContext = createContext<PhoneData | null>(null)

const readPhone = (): Promise<{ state: PhoneState; sheds: StoredShed[] }> =>
  orReadable(async () => ({ state: await db.state(), sheds: await allSheds(db) }))
const readWaiting = (): Promise<number> => orReadable(() => countWaiting(db))

/** Asked only while somebody might need it. Without an answer the link is not shown. */
function useCanResetPassword(signedOut: boolean): boolean {
  const [can, setCan] = useState(false)
  useEffect(() => {
    if (!signedOut) return
    let open = true
    // An answer can come after the app was closed, when there is nothing left to tell.
    const ask = () =>
      void api.canSendMail().then(
        (answer) => {
          if (open) setCan(answer)
        },
        () => undefined,
      )
    ask()
    window.addEventListener('online', ask)
    return () => {
      open = false
      window.removeEventListener('online', ask)
    }
  }, [signedOut])
  return can
}

export function DataProvider({ children }: { children: ReactNode }) {
  useEffect(() => sync.start(), [])
  const phoneNow = useLiveQuery(readPhone)
  const waiting = useLiveQuery(readWaiting)
  const read = waiting === undefined ? undefined : phoneNow
  const canResetPassword = useCanResetPassword(!!read && (!read.state.user || read.state.expired))

  const data = useMemo((): PhoneData => {
    const sheds = read?.sheds ?? []
    const current = sheds.find((s) => s.id === read?.state.shedId) ?? sheds[0] ?? null
    return { state: read?.state, sheds, current, waiting: waiting ?? 0, canResetPassword }
  }, [read, waiting, canResetPassword])

  return <PhoneContext value={data}>{children}</PhoneContext>
}

export function usePhone(): PhoneData {
  const data = useContext(PhoneContext)
  if (!data) throw new Error('Put <DataProvider> around the app.')
  return data
}

function statusOf(state: PhoneState | undefined): SessionApi['status'] {
  if (!state) return 'loading'
  if (!state.user) return 'guest'
  return state.expired ? 'expired' : 'signed-in'
}

const calls: Pick<SessionApi, 'signIn' | 'signUp' | 'signOut' | 'forgotPassword' | 'resetPassword'> = {
  signIn: (email, password) => signIn(phone, email, password),
  signUp: (name, email, password) => signUp(phone, name, email, password),
  signOut: (force = false) => signOut(phone, force),
  forgotPassword: (email) => outcome(() => api.forgotPassword(email.trim())),
  resetPassword: (token, email, password) => outcome(() => api.resetPassword(token, email.trim(), password)),
}

export function useSession(): SessionApi {
  const { state, canResetPassword } = usePhone()
  return useMemo(
    () => ({ ...calls, status: statusOf(state), user: state?.user ?? null, canResetPassword }),
    [state, canResetPassword],
  )
}
