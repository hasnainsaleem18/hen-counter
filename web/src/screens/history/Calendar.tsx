import { Link } from 'react-router'
import type { MonthDay } from '@/data/types'
import { classes } from '@/ui/classes'
import { countOf, daysAfterMonday, longDate, number } from '@/ui/words'
import styles from './Calendar.module.css'

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

const spokenEggs = ({ hens, eggs }: MonthDay) =>
  eggs !== null ? countOf(eggs, 'egg') : hens !== null ? 'no eggs saved' : 'nothing saved'
const spoken = (one: MonthDay, today: string) =>
  [longDate(one.day), spokenEggs(one), one.day === today && 'today'].filter(Boolean).join(', ')

/** A month of days with their eggs. Every day that has come can be opened, also to add what was forgotten. */
export function Calendar({ days, today }: { days: MonthDay[]; today: string }) {
  const first = days[0]
  if (!first) return null
  return (
    <div>
      <div className={styles.week} aria-hidden="true">
        {weekdays.map((name) => (
          <span key={name}>{name}</span>
        ))}
      </div>
      <ul className={styles.month}>
        {days.map((one, i) => {
          const date = Number(one.day.slice(8))
          const any = one.hens !== null || one.eggs !== null
          const eggs = one.eggs === null ? '–' : number(one.eggs)
          return (
            <li key={one.day} style={i === 0 ? { gridColumnStart: daysAfterMonday(one.day) + 1 } : undefined}>
              {one.day > today ? (
                <span className={classes(styles.day, styles.later)}>{date}</span>
              ) : (
                <Link
                  to={`/history/${one.day}`}
                  aria-label={spoken(one, today)}
                  className={classes(styles.day, any && styles.any, one.day === today && styles.today)}
                >
                  <span>{date}</span>
                  {any && <b className={classes(eggs.length > 3 && styles.long)}>{eggs}</b>}
                </Link>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
