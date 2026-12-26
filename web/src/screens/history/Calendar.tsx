import { Link } from 'react-router'
import type { MonthDay } from '@/data/types'
import { classes } from '@/ui/classes'
import { countOf, daysAfterMonday, longDate, number } from '@/ui/words'
import styles from './Calendar.module.css'

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

const spoken = ({ day, eggs, any, missing }: MonthDay, today: string) =>
  [
    longDate(day),
    any ? countOf(eggs, 'egg') : 'nothing saved',
    missing && 'some hens not seen',
    day === today && 'today',
  ]
    .filter(Boolean)
    .join(', ')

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
          return (
            <li key={one.day} style={i === 0 ? { gridColumnStart: daysAfterMonday(one.day) + 1 } : undefined}>
              {one.day > today ? (
                <span className={classes(styles.day, styles.later)}>{date}</span>
              ) : (
                <Link
                  to={`/history/${one.day}`}
                  aria-label={spoken(one, today)}
                  className={classes(
                    styles.day,
                    one.any && styles.any,
                    one.day === today && styles.today,
                    one.missing && styles.missing,
                  )}
                >
                  <span>{date}</span>
                  {one.any && <b>{number(one.eggs)}</b>}
                </Link>
              )}
            </li>
          )
        })}
      </ul>
      {days.some(({ missing }) => missing) && (
        <p className={styles.legend}>
          <span className={styles.missing} aria-hidden="true" />
          Some hens were not seen that day
        </p>
      )}
    </div>
  )
}
