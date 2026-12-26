import { useState, type SubmitEvent } from 'react'
import { Navigate } from 'react-router'
import { useSession } from '@/data'
import { Button, ButtonLink } from '@/ui/Button'
import { Field } from '@/ui/Field'
import { Wrong } from '@/ui/Wrong'
import { PlainPage } from '../PlainPage'
import { useSaving } from '../useSaving'
import styles from './AccountPage.module.css'

export function ForgotPage() {
  const { canResetPassword, forgotPassword, status } = useSession()
  const { busy, wrong, fields, run } = useSaving()
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  if (!canResetPassword && status !== 'loading') return <Navigate to="/sign-in" replace />

  const submit = async (event: SubmitEvent) => {
    event.preventDefault()
    setSent(await run(() => forgotPassword(email.trim())))
  }
  return (
    <PlainPage title="New password" intro="We send you a link to choose a new one.">
      <form className={styles.form} onSubmit={(event) => void submit(event)}>
        <div className={styles.fields}>
          <Field
            label="Email"
            type="email"
            autoComplete="username"
            placeholder="you@example.com"
            required
            value={email}
            wrong={fields.email}
            onChange={setEmail}
          />
          <p role="status">
            {sent && 'If there is an account with this email, the link is on its way. Look in your mail.'}
          </p>
        </div>
        <div className={styles.buttons}>
          <Wrong>{fields.email ? null : wrong}</Wrong>
          <Button type="submit" look="main" disabled={busy}>
            {sent ? 'Send it again' : 'Send the link'}
          </Button>
          <ButtonLink to="/sign-in">Go back</ButtonLink>
        </div>
      </form>
    </PlainPage>
  )
}
