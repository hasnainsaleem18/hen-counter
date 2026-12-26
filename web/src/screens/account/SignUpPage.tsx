import { useState, type SubmitEvent } from 'react'
import { useSession, useSheds } from '@/data'
import { Button, ButtonLink } from '@/ui/Button'
import { Field } from '@/ui/Field'
import { Wrong } from '@/ui/Wrong'
import { PlainPage } from '../PlainPage'
import { useGoWhen } from '../useGoWhen'
import { useSaving } from '../useSaving'
import styles from './AccountPage.module.css'
import { useNext } from './useNext'

export function SignUpPage() {
  const { status, signUp } = useSession()
  const { sheds } = useSheds()
  const { next, keep } = useNext()
  const { busy, wrong, fields, run } = useSaving()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [done, setDone] = useState(false)
  useGoWhen(done && status === 'signed-in', next)

  const submit = async (event: SubmitEvent) => {
    event.preventDefault()
    setDone(await run(() => signUp(name.trim(), email.trim(), password)))
  }
  return (
    <PlainPage
      title="New account"
      intro={
        sheds.length > 0
          ? 'What you saved on this phone comes with you.'
          : 'Your records are safe if this phone breaks.'
      }
    >
      <form className={styles.form} onSubmit={(event) => void submit(event)}>
        <div className={styles.fields}>
          <Field
            label="Your name"
            autoComplete="name"
            required
            maxLength={60}
            value={name}
            wrong={fields.name}
            onChange={setName}
          />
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
          <Field
            label="Password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={password}
            wrong={fields.password}
            onChange={setPassword}
          />
        </div>
        <div className={styles.buttons}>
          <Wrong>{fields.name || fields.email || fields.password ? null : wrong}</Wrong>
          <Button type="submit" look="main" disabled={busy || done}>
            Make the account
          </Button>
          <ButtonLink to={keep('/sign-in')}>I have an account</ButtonLink>
        </div>
      </form>
    </PlainPage>
  )
}
