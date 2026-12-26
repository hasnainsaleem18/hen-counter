import { useSearchParams } from 'react-router'
import { useMonth, useToday } from '@/data'
import type { Month } from '@/data/types'
import { RoundButton } from '@/ui/Button'
import { Heading } from '@/ui/Heading'
import { Waiting } from '@/ui/Waiting'
import { isDay, monthAfter, monthKey, monthName, monthOf, number, type YearMonth } from '@/ui/words'
import { Calendar } from './Calendar'
import styles from './HistoryPage.module.css'
import { MonthBars } from './MonthBars'

export function HistoryPage() {
  const day = useToday()?.day
  const [params, setParams] = useSearchParams()
  if (!day) return <Waiting title="History" />

  const now = monthOf(day)
  const asked = `${params.get('month')}-01`
  const shown = isDay(asked) && asked <= day ? monthOf(asked) : now
  const go = (months: number) => setParams({ month: monthKey(monthAfter(shown, months)) }, { replace: true })
  return <MonthPage shown={shown} now={now} today={day} go={go} />
}

interface MonthPageProps {
  shown: YearMonth
  now: YearMonth
  today: string
  go(months: number): void
}

function MonthPage({ shown, now, today, go }: MonthPageProps) {
  const month = useMonth(shown.year, shown.month)
  const isNow = monthKey(shown) === monthKey(now)
  const name = monthName(shown, today)
  return (
    <main className={styles.history}>
      <header className={`planks ${styles.head}`}>
        <div className={styles.top}>
          <Heading title={name} live className={styles.title}>
            {name}
          </Heading>
          <div className={styles.arrows}>
            <RoundButton
              icon="left"
              look="glass"
              label={monthName(monthAfter(shown, -1), today)}
              onClick={() => go(-1)}
            />
            <RoundButton
              icon="right"
              look="glass"
              label={monthName(monthAfter(shown, 1), today)}
              disabled={isNow}
              onClick={() => go(1)}
            />
          </div>
        </div>
        {month && <Sum month={month} isNow={isNow} />}
      </header>
      {month && (
        <div className={styles.body}>
          <MonthBars month={month} today={today} />
          <Calendar days={month.days} today={today} />
        </div>
      )}
    </main>
  )
}

function Sum({ month: { days, eggs, average }, isNow }: { month: Month; isNow: boolean }) {
  if (eggs === 0) {
    return (
      <p className={styles.none}>
        {days.some(({ any }) => any) ? 'No eggs saved.' : 'Nothing saved.'}{' '}
        {isNow ? 'The eggs you add today will show here.' : 'Tap a day to add what you remember.'}
      </p>
    )
  }
  return (
    <p className={styles.sum}>
      <span className={`sign ${styles.eggs}`}>{number(eggs)}</span>{' '}
      <span>
        {eggs === 1 ? 'egg' : 'eggs'}
        {isNow ? ' so far' : ''},<br /> about {number(average)} a day
      </span>
    </p>
  )
}
