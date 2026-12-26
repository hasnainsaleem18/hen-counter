import type { Today } from '@/data/types'
import { useActions } from '@/data'
import { Stepper } from '@/ui/Stepper'
import { Wrong } from '@/ui/Wrong'
import { countOf, number } from '@/ui/words'
import { useSaving } from '../useSaving'
import { eggWords } from './eggWords'
import styles from './EggsToday.module.css'

interface Props {
  today: Today
  /** Opens the place to type the number. */
  onType(): void
}

export function EggsToday({ today, onType }: Props) {
  const { addEggs } = useActions()
  const { wrong, run } = useSaving()
  const { eggs, eggsYesterday } = today
  return (
    <section className={styles.eggs}>
      <div className={styles.words}>
        <h2>Eggs today</h2>
        <p>{eggWords(eggs, eggsYesterday)}</p>
      </div>
      <Stepper
        thing="egg"
        letters={number(eggs).length}
        loud
        canLess={eggs > 0}
        onLess={() => void run(() => addEggs(-1))}
        onMore={() => void run(() => addEggs(1))}
      >
        <button
          type="button"
          className={styles.number}
          aria-label={`${countOf(eggs, 'egg')}, type the number`}
          onClick={onType}
        >
          <span aria-live="polite">{number(eggs)}</span>
        </button>
      </Stepper>
      <Wrong>{wrong}</Wrong>
    </section>
  )
}
