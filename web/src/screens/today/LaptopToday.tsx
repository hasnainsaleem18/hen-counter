import { useMonth, useSync } from '@/data'
import { FileButton } from '@/ui/Button'
import { Heading } from '@/ui/Heading'
import { useNow } from '@/ui/useNow'
import { longDate, monthName, monthOf, number, weekday } from '@/ui/words'
import { useCountNow } from '../count/order'
import { Calendar } from '../history/Calendar'
import { syncSentence } from '../syncWords'
import { EggsToday } from './EggsToday'
import { HenBoard } from './HenBoard'
import styles from './LaptopToday.module.css'
import { SyncBar } from './SyncBar'
import type { TodayProps } from './TodayPage'

/** The same page with room: today and the month next to each other. */
export function LaptopToday({ today, shedName, onType }: TodayProps) {
  const { day } = today
  const { year, month: month0 } = monthOf(day)
  const month = useMonth(year, month0)
  const sync = useSync()
  const now = useNow()
  const countNow = useCountNow()
  // These have their own bar below the heading.
  const quiet = sync.state === 'offline' || sync.state === 'problem' || sync.state === 'gone'
  const monthWord = monthName(monthOf(day), day)
  return (
    <main className={styles.today}>
      <header className={styles.head}>
        <div>
          <Heading title="Today" className={styles.shed}>
            {shedName}
          </Heading>
          <p className={styles.date}>
            {weekday(day)}, {longDate(day)}. {!quiet && syncSentence(sync, now)}
          </p>
        </div>
        <FileButton
          look="main"
          icon="film"
          className={styles.video}
          accept="video/*,image/*"
          onFile={(file) => countNow({ file })}
        >
          Count from a saved video
        </FileButton>
      </header>
      <SyncBar />

      <div className={styles.columns}>
        <div className={styles.now}>
          <HenBoard today={today} card />
          <EggsToday today={today} onType={onType} />
        </div>
        <section>
          <h2>{monthWord}</h2>
          {month && month.eggs > 0 && (
            <p className={styles.sum}>
              <span className={`sign ${styles.number}`}>{number(month.eggs)}</span>{' '}
              <span>
                {month.eggs === 1 ? 'egg' : 'eggs'} in {monthWord} so far, about {number(month.average)} a day
              </span>
            </p>
          )}
          {month && <Calendar days={month.days} today={day} />}
        </section>
      </div>
    </main>
  )
}
