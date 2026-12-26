import { Link } from 'react-router'
import type { MonthDay } from '@/data/types'
import { Icon } from '@/ui/Icon'
import { countOf, dayAfter, number, weekday } from '@/ui/words'
import styles from './DayList.module.css'

function nameOf(day: string, today: string): string {
  if (day === today) return 'Today'
  if (day === dayAfter(today, -1)) return 'Yesterday'
  return `${weekday(day)} ${Number(day.slice(8))}`
}

/** Hens and eggs of every day that has something saved, the latest first. */
export function DayList({ days, today }: { days: MonthDay[]; today: string }) {
  const saved = days.filter(({ hens, eggs }) => hens !== null || eggs !== null).reverse()
  if (saved.length === 0) return null
  return (
    <section>
      <h2>Day by day</h2>
      <ul className={styles.list}>
        {saved.map(({ day, hens, eggs }) => {
          const name = nameOf(day, today)
          const spoken = [
            name,
            hens === null ? 'hens not counted' : countOf(hens, 'hen'),
            eggs === null ? 'no eggs saved' : countOf(eggs, 'egg'),
          ]
          return (
            <li key={day}>
              <Link to={`/history/${day}`} aria-label={spoken.join(', ')} className={styles.row}>
                <span>{name}</span>
                <Amount n={hens} thing="hen" />
                <Amount n={eggs} thing="egg" />
                <Icon name="right" size={20} />
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

const Amount = ({ n, thing }: { n: number | null; thing: string }) => (
  <span className={styles.amount}>
    {n === null ? '–' : <b>{number(n)}</b>} {n === 1 ? thing : `${thing}s`}
  </span>
)
