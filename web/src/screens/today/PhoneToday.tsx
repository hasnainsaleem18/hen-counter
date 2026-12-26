import { longDate, weekday } from '@/ui/words'
import { EggsToday } from './EggsToday'
import { HenBoard } from './HenBoard'
import styles from './PhoneToday.module.css'
import { SyncBar } from './SyncBar'
import type { TodayProps } from './TodayPage'

export function PhoneToday({ today, shedName, onType }: TodayProps) {
  return (
    <main className={styles.page}>
      <HenBoard today={today}>
        <div className={styles.top}>
          <span className={styles.shed}>{shedName}</span>
          <span>
            {weekday(today.day)}, {longDate(today.day)}
          </span>
        </div>
      </HenBoard>
      <SyncBar />
      <div className={styles.eggs}>
        <EggsToday today={today} onType={onType} />
      </div>
    </main>
  )
}
