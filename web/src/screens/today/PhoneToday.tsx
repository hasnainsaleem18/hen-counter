import { Button } from '@/ui/Button'
import { longDate, weekday } from '@/ui/words'
import { EggsToday } from './EggsToday'
import { HenBoard } from './HenBoard'
import { HenNumber } from './HenNumber'
import { MissingHens } from './MissingHens'
import styles from './PhoneToday.module.css'
import { SeenPill } from './SeenPill'
import { SyncBar } from './SyncBar'
import type { TodayProps } from './TodayPage'
import { WeekBars } from './WeekBars'

export function PhoneToday({ today, shedName, canEdit, ask }: TodayProps) {
  const { day, total, missing, week } = today
  return (
    <main className={styles.today}>
      <HenBoard total={today.total}>
        <div className={styles.top}>
          <span className={styles.shed}>{shedName}</span>
          <span>
            {weekday(day)}, {longDate(day)}
          </span>
        </div>
        <HenNumber total={total} heads onChange={canEdit ? () => ask('total') : null} />
        {missing === 0 && (
          <div>
            <SeenPill today={today} />
          </div>
        )}
      </HenBoard>
      <SyncBar />
      {missing > 0 && <MissingHens today={today} canEdit={canEdit} />}
      <div className={styles.rest}>
        <EggsToday today={today} canEdit={canEdit} onType={() => ask('eggs')} />
        {missing === 0 && <WeekBars week={week} />}
        {canEdit ? (
          <div className={styles.buttons}>
            <Button icon="plus" onClick={() => ask('new')}>
              New hen
            </Button>
            <Button icon="minus" onClick={() => ask('died')}>
              A hen died
            </Button>
          </div>
        ) : (
          <p className={styles.look}>You can look at everything here. The owner can let you change things too.</p>
        )}
      </div>
    </main>
  )
}
