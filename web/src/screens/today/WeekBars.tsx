import type { CSSProperties } from 'react'
import type { Today } from '@/data/types'
import { number, shortDay } from '@/ui/words'
import styles from './WeekBars.module.css'

/** The eggs of the last seven days, today last. */
export function WeekBars({ week }: { week: Today['week'] }) {
  const most = Math.max(1, ...week.map(({ eggs }) => eggs))
  const words = week.map(({ day, eggs }) => `${shortDay(day)} ${number(eggs)}`).join(', ')
  return (
    <div role="img" aria-label={`Eggs in the last seven days: ${words}`} className={styles.week}>
      {week.map(({ day, eggs }) => (
        <div key={day} className={styles.day}>
          <span>{number(eggs)}</span>
          <span className={styles.bar} style={{ '--part': eggs / most } as CSSProperties} />
          <span className={styles.name}>{shortDay(day)}</span>
        </div>
      ))}
    </div>
  )
}
