import { ButtonLink } from '@/ui/Button'
import styles from './MakeAccount.module.css'

/** Nobody has to have an account. This says plainly what one is for. */
export function MakeAccount() {
  return (
    <section className={styles.account}>
      <h2>Use it with your family</h2>
      <p>
        Now your records are only on this phone. With an account your family sees the same numbers on their phones, and
        nothing is lost if this phone breaks.
      </p>
      <ButtonLink look="main" to="/sign-up?next=/shed">
        Make an account
      </ButtonLink>
      <ButtonLink to="/sign-in?next=/shed">I have an account</ButtonLink>
    </section>
  )
}
