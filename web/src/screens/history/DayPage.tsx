import { useState } from 'react'
import { Navigate, useParams } from 'react-router'
import { useActions, useDay, useSession, useSheds, useToday } from '@/data'
import type { Day, HenRecord, LogLine } from '@/data/types'
import { Button, RoundLink } from '@/ui/Button'
import { Heading } from '@/ui/Heading'
import { Waiting } from '@/ui/Waiting'
import { Wrong } from '@/ui/Wrong'
import { clock, countOf, dayAndDate, isDay, monthKey, monthName, monthOf, number } from '@/ui/words'
import { useSaving } from '../useSaving'
import { canUndo, changeWords, recordWords, who, whoIs } from './describe'
import { AddSheet, DayEggsSheet, EditSheet } from './DaySheets'
import styles from './DayPage.module.css'

export function DayPage() {
  const { day = '' } = useParams()
  const today = useToday()?.day
  if (!today) return <Waiting title="One day" />
  if (!isDay(day) || day > today) return <Navigate to="/history" replace />
  return <OneDay key={day} date={day} today={today} />
}

type Asking = { what: 'eggs' } | { what: 'add' } | { what: 'record'; record: HenRecord }

function OneDay({ date, today }: { date: string; today: string }) {
  const day = useDay(date)
  const { current, canEdit } = useSheds()
  const { user } = useSession()
  const [asking, setAsking] = useState<Asking | null>(null)
  const close = () => setAsking(null)
  if (!day || !current) return <Waiting title={dayAndDate(date)} />

  const { total, eggs, eggsBy, records, changes } = day
  const hasEggs = eggs > 0 || eggsBy !== null
  const month = monthOf(date)
  return (
    <main className={styles.page}>
      <header className={`planks ${styles.head}`}>
        <div className={styles.top}>
          <RoundLink
            icon="left"
            look="glass"
            label={`Back to ${monthName(month, today)}`}
            to={`/history?month=${monthKey(month)}`}
          />
          <span>{current.name}</span>
        </div>
        <Heading title={dayAndDate(date)} className={styles.title}>
          {dayAndDate(date)}
        </Heading>
        <Numbers total={total} eggs={eggs} />
      </header>

      <div className={styles.body}>
        <section>
          <h2>What was saved</h2>
          {!hasEggs && records.length === 0 && <p className={styles.none}>Nothing was saved on this day.</p>}
          <ul>
            {hasEggs && (
              <li className={styles.row}>
                <Line words={countOf(eggs, 'egg')} by={eggsBy && `${whoIs(eggsBy.name, user)}, ${clock(eggsBy.at)}`} />
                {canEdit && (
                  <Button small aria-label="Edit the eggs" onClick={() => setAsking({ what: 'eggs' })}>
                    Edit
                  </Button>
                )}
              </li>
            )}
            {records.map((record) => (
              <li key={record.id} className={styles.row}>
                <Line words={recordWords(record)} by={`${who(record, user)}, ${clock(record.at)}`} />
                {canEdit && (
                  <Button
                    small
                    aria-label={`Edit: ${recordWords(record)}`}
                    onClick={() => setAsking({ what: 'record', record })}
                  >
                    Edit
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </section>

        {changes.length > 0 && <Changes changes={changes} canEdit={canEdit} />}

        {canEdit && (
          <Button icon="plus" className={styles.add} onClick={() => setAsking({ what: 'add' })}>
            Add something for this day
          </Button>
        )}
      </div>

      {asking?.what === 'eggs' && <DayEggsSheet day={date} eggs={eggs} onClose={close} />}
      {asking?.what === 'add' && <AddSheet day={date} onClose={close} />}
      {asking?.what === 'record' && <EditSheet record={asking.record} onClose={close} />}
    </main>
  )
}

const Numbers = ({ total, eggs }: Pick<Day, 'total' | 'eggs'>) => (
  <div className={styles.numbers}>
    <p>
      <span className={`sign ${styles.number}`}>{number(total)}</span> {total === 1 ? 'hen' : 'hens'}
    </p>
    <p>
      <span className={`sign ${styles.number} ${styles.eggs}`}>{number(eggs)}</span> {eggs === 1 ? 'egg' : 'eggs'}
    </p>
  </div>
)

const Line = ({ words, by }: { words: string; by: string | null }) => (
  <div>
    <div className={styles.words}>{words}</div>
    {by && <div className={styles.by}>{by}</div>}
  </div>
)

function Changes({ changes, canEdit }: { changes: LogLine[]; canEdit: boolean }) {
  const { user } = useSession()
  const { undo } = useActions()
  const { busy, wrong, run } = useSaving()
  return (
    <section>
      <h2>Who changed what</h2>
      <Wrong>{wrong}</Wrong>
      <ul>
        {changes.map((line) => (
          <li key={line.id} className={styles.row}>
            <Line words={changeWords(line)} by={`${who(line, user)}, ${clock(line.at)}`} />
            {canEdit && canUndo(line, changes) && (
              <Button
                small
                disabled={busy}
                aria-label={`Undo: ${changeWords(line)}`}
                onClick={() => void run(() => undo(line.id))}
              >
                Undo
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
