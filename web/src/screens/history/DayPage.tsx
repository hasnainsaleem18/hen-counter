import { useEffect, useRef, useState } from 'react'
import { Navigate, useParams } from 'react-router'
import { useDay, useSheds, useToday } from '@/data'
import type { Day, HenRecord } from '@/data/types'
import { Button, RoundLink } from '@/ui/Button'
import { Heading } from '@/ui/Heading'
import { Waiting } from '@/ui/Waiting'
import { clock, countOf, dayAndDate, isDay, monthKey, monthName, monthOf, number } from '@/ui/words'
import { countWords } from './countWords'
import { AddSheet, CountSheet, DayEggsSheet } from './DaySheets'
import styles from './DayPage.module.css'

export function DayPage() {
  const { day = '' } = useParams()
  const today = useToday()?.day
  if (!today) return <Waiting title="One day" />
  if (!isDay(day) || day > today) return <Navigate to="/history" replace />
  return <OneDay key={day} date={day} today={today} />
}

type Asking = { what: 'eggs' } | { what: 'add' } | { what: 'count'; count: HenRecord }

function OneDay({ date, today }: { date: string; today: string }) {
  const day = useDay(date)
  const { current } = useSheds()
  const [asking, setAsking] = useState<Asking | null>(null)
  const close = () => setAsking(null)

  // The button that opened the sheet goes away with a deleted count, so the focus moves to the heading of the list.
  const listHeading = useRef<HTMLHeadingElement>(null)
  const deleted = useRef(false)
  useEffect(() => {
    if (asking || !deleted.current) return
    deleted.current = false
    listHeading.current?.focus()
  }, [asking])

  if (!day || !current) return <Waiting title={dayAndDate(date)} />

  const { hens, eggs, eggsAt, counts } = day
  const hasEggs = eggs > 0 || eggsAt !== null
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
          <span className={styles.shed}>{current.name}</span>
        </div>
        <Heading title={dayAndDate(date)} className={styles.title}>
          {dayAndDate(date)}
        </Heading>
        <Numbers hens={hens} eggs={eggs} />
      </header>

      <div className={styles.body}>
        <section>
          <h2 ref={listHeading} tabIndex={-1}>
            What was saved
          </h2>
          {!hasEggs && counts.length === 0 && <p className={styles.none}>Nothing was saved on this day.</p>}
          <ul>
            {hasEggs && (
              <li className={styles.row}>
                <Line words={countOf(eggs, 'egg')} at={eggsAt} />
                <Button small aria-label="Edit the eggs" onClick={() => setAsking({ what: 'eggs' })}>
                  Edit
                </Button>
              </li>
            )}
            {counts.map((count) => (
              <li key={count.id} className={styles.row}>
                <Line words={countWords(count)} at={count.at} />
                <Button
                  small
                  aria-label={`Edit: ${countWords(count)}, ${clock(count.at)}`}
                  onClick={() => setAsking({ what: 'count', count })}
                >
                  Edit
                </Button>
              </li>
            ))}
          </ul>
        </section>

        <Button icon="plus" className={styles.add} onClick={() => setAsking({ what: 'add' })}>
          Add something for this day
        </Button>
      </div>

      {asking?.what === 'eggs' && <DayEggsSheet day={date} eggs={eggs} onClose={close} />}
      {asking?.what === 'add' && <AddSheet day={date} onClose={close} />}
      {asking?.what === 'count' && (
        <CountSheet count={asking.count} onDeleted={() => (deleted.current = true)} onClose={close} />
      )}
    </main>
  )
}

const Numbers = ({ hens, eggs }: Pick<Day, 'hens' | 'eggs'>) => (
  <div className={styles.numbers}>
    {hens === null ? (
      <p>
        <span className="spoken">Hens not counted</span>
        <span aria-hidden="true" className={`sign ${styles.number}`}>
          –
        </span>{' '}
        <span aria-hidden="true">hens</span>
      </p>
    ) : (
      <p>
        <span className={`sign ${styles.number}`}>{number(hens)}</span> {hens === 1 ? 'hen' : 'hens'}
      </p>
    )}
    <p>
      <span className={`sign ${styles.number} ${styles.eggs}`}>{number(eggs)}</span> {eggs === 1 ? 'egg' : 'eggs'}
    </p>
  </div>
)

const Line = ({ words, at }: { words: string; at: number | null }) => (
  <div>
    <div className={styles.words}>{words}</div>
    {at !== null && <div className={styles.at}>{clock(at)}</div>}
  </div>
)
