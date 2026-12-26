import { useMonth, useSync } from '@/data'
import { Button, FileButton } from '@/ui/Button'
import { Heading } from '@/ui/Heading'
import { useNow } from '@/ui/useNow'
import { longDate, monthName, monthOf, number, weekday } from '@/ui/words'
import { useCountNow } from '../count/order'
import { Calendar } from '../history/Calendar'
import { MonthBars } from '../history/MonthBars'
import { syncSentence } from '../syncWords'
import { EggsToday } from './EggsToday'
import { HenBoard } from './HenBoard'
import { HenNumber } from './HenNumber'
import styles from './LaptopToday.module.css'
import { LastChanges } from './LastChanges'
import { MissingHens } from './MissingHens'
import { SeenPill } from './SeenPill'
import { SyncBar } from './SyncBar'
import type { TodayProps } from './TodayPage'

/** The same page with room: today and the month next to each other. */
export function LaptopToday({ today, shedName, canEdit, ask }: TodayProps) {
  const { day, total, missing } = today
  const { year, month: month0 } = monthOf(day)
  const month = useMonth(year, month0)
  const sync = useSync()
  const now = useNow()
  const countNow = useCountNow()
  const quiet = sync.state === 'offline' || sync.state === 'problem'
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
        {canEdit && (
          <div className={styles.buttons}>
            <Button icon="plus" className={styles.small} onClick={() => ask('new')}>
              New hen
            </Button>
            <Button icon="minus" className={styles.small} onClick={() => ask('died')}>
              A hen died
            </Button>
            <FileButton look="main" icon="film" accept="video/*,image/*" onFile={(file) => countNow({ file })}>
              Count from a saved video
            </FileButton>
          </div>
        )}
      </header>
      <SyncBar />
      {missing > 0 && <MissingHens today={today} canEdit={canEdit} />}

      <div className={styles.columns}>
        <HenBoard total={today.total} card>
          <HenNumber total={total} heads={false} onChange={canEdit ? () => ask('total') : null} />
          {missing === 0 && (
            <div>
              <SeenPill today={today} />
            </div>
          )}
        </HenBoard>
        <div className={styles.eggs}>
          <EggsToday today={today} canEdit={canEdit} onType={() => ask('eggs')} />
          {month && <MonthBars month={month} today={day} />}
          {month && month.eggs > 0 && (
            <p className={styles.sum}>
              <span className={`sign ${styles.number}`}>{number(month.eggs)}</span>{' '}
              <span>
                eggs in {monthWord} so far, about {number(month.average)} a day
              </span>
            </p>
          )}
        </div>
        <section>
          <h2>{monthWord}</h2>
          {month && <Calendar days={month.days} today={day} />}
        </section>
        <LastChanges today={day} />
      </div>
    </main>
  )
}
