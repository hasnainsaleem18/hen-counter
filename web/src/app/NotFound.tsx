import { ButtonLink } from '@/ui/Button'
import { PlainPage } from '@/screens/PlainPage'
import styles from './Alone.module.css'

export function NotFound() {
  return (
    <PlainPage title="Nothing here" intro="This address does not lead to a page." hen>
      <div className={styles.buttons}>
        <ButtonLink look="main" to="/">
          Go to the start
        </ButtonLink>
      </div>
    </PlainPage>
  )
}
