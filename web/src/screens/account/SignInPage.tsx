import { useState, type SubmitEvent } from 'react'
import { Link } from 'react-router'
import { useSession } from '@/data'
import { Button, ButtonLink } from '@/ui/Button'
import { Field } from '@/ui/Field'
import { Wrong } from '@/ui/Wrong'
import { PlainPage } from '../PlainPage'
import { useGoWhen } from '../useGoWhen'
import { useSaving } from '../useSaving'
import styles from './AccountPage.module.css'
import { useNext } from './useNext'

export function SignInPage() {
  const { status, user, signIn, canResetPassword } = useSession()
  const { next, keep } = useNext()
  const { busy, wrong, run } = useSaving()
  const [typed, setEmail] = useState<string | null>(null)
  const email = typed ?? (status === 'expired' ? (user?.email ?? '') : '')
  const [password, setPassword] = useState('')
  const [done, setDone] = useState(false)
  useGoWhen(done && status === 'signed-in', next)

  const submit = async (event: SubmitEvent) => {
    event.preventDefault()
    setDone(await run(() => signIn(email.trim(), password)))
  }
  return (
    <PlainPage title="Sign in" sign={<HenCounter />} hen>
      <form className={styles.form} onSubmit={(event) => void submit(event)}>
        <div className={styles.fields}>
          <Field
            label="Email"
            type="email"
            autoComplete="username"
            placeholder="you@example.com"
            required
            value={email}
            onChange={setEmail}
          />
          <Field
            label="Password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={setPassword}
          />
          {canResetPassword && (
            <Link to="/forgot" className={styles.link}>
              Forgot your password?
            </Link>
          )}
        </div>
        <div className={styles.buttons}>
          <Wrong>{wrong}</Wrong>
          <Button type="submit" look="main" disabled={busy || done}>
            Sign in
          </Button>
          <ButtonLink to={keep('/sign-up')}>Make a new account</ButtonLink>
        </div>
        {status === 'guest' && (
          <div className={styles.without}>
            <Link to="/">Count without an account</Link>
            <p>Your records then stay only on this phone.</p>
          </div>
        )}
      </form>
    </PlainPage>
  )
}

const HenCounter = () => (
  <>
    Hen
    <br />
    counter
    <span className="spoken">, sign in</span>
  </>
)
