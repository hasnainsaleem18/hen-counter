import type { CSSProperties } from 'react'
import type { Month } from '@/data/types'
import { longDate, number } from '@/ui/words'
import styles from './MonthBars.module.css'

/** The eggs of every day of a month. The numbers themselves are in the calendar. */
export function MonthBars({ month: { days, most }, today }: { month: Month; today: string }) {
  const first = days[0]
  const last = days.at(-1)
  if (!first || !last || !most) return null
  return (
    <div>
      <div
        role="img"
        aria-label={`Eggs each day from ${longDate(first.day)} to ${longDate(last.day)}`}
        className={styles.bars}
        style={{ '--days': days.length } as CSSProperties}
      >
        {days.map(({ day, eggs }) => (
          <span
            key={day}
            data-when={day === today ? 'today' : day > today ? 'later' : 'before'}
            style={{ '--part': eggs / most.eggs } as CSSProperties}
          />
        ))}
      </div>
      <div className={styles.under}>
        <span>{longDate(first.day)}</span>
        <span>
          Most: {number(most.eggs)}, on {longDate(most.day)}
        </span>
        <span aria-hidden="true">{Number(last.day.slice(8))}</span>
      </div>
    </div>
  )
}
