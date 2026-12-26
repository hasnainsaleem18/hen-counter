import { useActions } from '@/data'
import type { Today } from '@/data/types'
import { Button } from '@/ui/Button'
import { Wrong } from '@/ui/Wrong'
import { countOf, number, whenSeen } from '@/ui/words'
import { useCountNow } from '../count/order'
import { useSaving } from '../useSaving'
import styles from './MissingHens.module.css'

interface Props {
  today: Today
  canEdit: boolean
}

/** The loudest thing in the app: hens that were not seen in the last count. */
export function MissingHens({ today: { missing, lastCount, day }, canEdit }: Props) {
  const { foundHens } = useActions()
  const { busy, wrong, run } = useSaving()
  const countNow = useCountNow()
  return (
    <section className={styles.missing}>
      <h2 className={`sign ${styles.title}`}>{countOf(missing, 'hen')} not seen</h2>
      <p>
        {lastCount && `The count ${whenSeen(lastCount.at, day)} found ${number(lastCount.n)}. `}
        Look in the baskets, behind the drinker and under the perch.
      </p>
      <Wrong>{wrong}</Wrong>
      {canEdit && (
        <div className={styles.buttons}>
          <Button look="ink" icon="check" disabled={busy} onClick={() => void run(() => foundHens(missing))}>
            {missing === 1 ? 'I found it' : 'I found them'}
          </Button>
          <Button look="paper" icon="camera" onClick={() => countNow({ mode: 'sweep' })}>
            Count again
          </Button>
        </div>
      )}
    </section>
  )
}
