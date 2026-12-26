import { useState, type SubmitEvent } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router'
import { useSession } from '@/data'
import { Button } from '@/ui/Button'
import { Field } from '@/ui/Field'
import { Wrong } from '@/ui/Wrong'
import { PlainPage } from '../PlainPage'
import { useSaving } from '../useSaving'
import styles from './AccountPage.module.css'

/** The page behind the link in the email: `/reset?token=...&email=...` */
export function ResetPage() {
  const { resetPassword } = useSession()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { busy, wrong, fields, run } = useSaving()
  const [password, setPassword] = useState('')
  const token = params.get('token')
  const email = params.get('email')
  if (!token || !email) return <Navigate to="/sign-in" replace />

  const submit = async (event: SubmitEvent) => {
    event.preventDefault()
    if (await run(() => resetPassword(token, email, password))) await navigate('/sign-in', { replace: true })
  }
  return (
    <PlainPage title="New password" intro={`For ${email}`}>
      <form className={styles.form} onSubmit={(event) => void submit(event)}>
        <input type="hidden" autoComplete="username" value={email} readOnly />
        <Field
          label="New password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          value={password}
          wrong={fields.password}
          onChange={setPassword}
        />
        <div className={styles.buttons}>
          <Wrong>{fields.password ? null : wrong}</Wrong>
          <Button type="submit" look="main" disabled={busy}>
            Save the password
          </Button>
        </div>
      </form>
    </PlainPage>
  )
}
