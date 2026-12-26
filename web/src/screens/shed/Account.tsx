import { useState } from 'react'
import { useSession, useSheds } from '@/data'
import { Button, ButtonLink } from '@/ui/Button'
import styles from './Account.module.css'
import { SignOutSheet } from './SignOutSheet'

/** Nobody has to have an account. This says plainly what one is for. */
export function MakeAccount() {
  return (
    <section className={styles.make}>
      <h2>Keep your records safe</h2>
      <p>
        Now your records are only on this phone. With an account nothing is lost if this phone breaks, and you can see
        your records on another phone too.
      </p>
      <ButtonLink look="main" to="/sign-up?next=/shed">
        Make an account
      </ButtonLink>
      <ButtonLink to="/sign-in?next=/shed">I have an account</ButtonLink>
    </section>
  )
}

export function Account() {
  const { user } = useSession()
  const { sheds } = useSheds()
  const [leaving, setLeaving] = useState(false)
  if (!user) return null
  return (
    <section>
      <h2>Your account</h2>
      <div className={styles.row}>
        <p className={styles.email}>{user.email}</p>
        <Button small onClick={() => setLeaving(true)}>
          Sign out
        </Button>
      </div>
      {leaving && <SignOutSheet sheds={sheds.length} onClose={() => setLeaving(false)} />}
    </section>
  )
}
