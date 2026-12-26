import { Link } from 'react-router'
import type { Today } from '@/data/types'
import { Icon } from '@/ui/Icon'
import { whenSeen } from '@/ui/words'
import styles from './SeenPill.module.css'

/** The good news of the last count, or a way to make the first one. */
export function SeenPill({ today: { lastCount, total, day } }: { today: Today }) {
  if (!lastCount) {
    return (
      <Link to="/" className={styles.pill}>
        <Icon name="camera" size={22} weight={2.4} />
        Not counted yet. Count now
      </Link>
    )
  }
  return (
    <div className={styles.pill}>
      <Icon name="check" size={22} weight={2.6} />
      {lastCount.n >= total ? `All seen ${whenSeen(lastCount.at, day)}` : 'No hens missing'}
    </div>
  )
}
