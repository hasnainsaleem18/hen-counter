import { useDay, useSession } from '@/data'
import type { Day, User } from '@/data/types'
import { clock, countOf, dayAfter } from '@/ui/words'
import { changeWords, recordWords, who, whoIs } from '../history/describe'
import styles from './LastChanges.module.css'

interface Line {
  id: string
  words: string
  by: string
  at: number
}

/** Everything of one day: what was saved and what was changed. */
function linesOf({ day, eggs, eggsBy, records, changes }: Day, user: User | null): Line[] {
  return [
    ...(eggsBy
      ? [{ id: `eggs ${day}`, words: countOf(eggs, 'egg'), by: whoIs(eggsBy.name, user), at: eggsBy.at }]
      : []),
    ...records.map((record) => ({
      id: record.id,
      words: recordWords(record),
      by: who(record, user),
      at: record.at,
    })),
    ...changes.map((line) => ({ id: line.id, words: changeWords(line), by: who(line, user), at: line.at })),
  ]
}

/** The newest lines of today and yesterday. */
export function LastChanges({ today }: { today: string }) {
  const { user } = useSession()
  const now = useDay(today)
  const before = useDay(dayAfter(today, -1))
  const lines = [
    ...(now ? linesOf(now, user).map((line) => ({ ...line, when: clock(line.at) })) : []),
    ...(before ? linesOf(before, user).map((line) => ({ ...line, when: `yesterday ${clock(line.at)}` })) : []),
  ]
    .sort((a, b) => b.at - a.at)
    .slice(0, 6)
  return (
    <section className={styles.changes}>
      <h2>Who changed what</h2>
      {lines.length === 0 && <p>Nothing was saved today or yesterday.</p>}
      <ul>
        {lines.map(({ id, words, by, when }) => (
          <li key={id}>
            <div className={styles.words}>{words}</div>
            <div className={styles.by}>
              {by}, {when}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
