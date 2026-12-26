import type { CSSProperties, ReactNode } from 'react'
import { Link } from 'react-router'
import type { Today } from '@/data/types'
import { classes } from '@/ui/classes'
import { Heading } from '@/ui/Heading'
import { Hen } from '@/ui/Hen'
import { Icon } from '@/ui/Icon'
import { number, whenSeen } from '@/ui/words'
import { useCountNow } from '../count/order'
import styles from './HenBoard.module.css'

interface Props {
  today: Today
  /** A card on a laptop, where the name of the shed is the heading. On a phone it is the top of the page. */
  card?: boolean
  children?: ReactNode
}

/** The painted board with the white hen: the last count, as large as the board allows, and the way to the next one. */
export function HenBoard({ today: { lastCount, day }, card, children }: Props) {
  const countNow = useCountNow()
  const text = lastCount ? number(lastCount.n) : null
  const count = lastCount ? (
    <>
      <span className={styles.number}>{text}</span>{' '}
      <span className={styles.when}>
        {lastCount.n === 1 ? 'hen' : 'hens'} counted {whenSeen(lastCount.at, day)}
      </span>
    </>
  ) : (
    <span className={styles.none}>Today</span>
  )
  return (
    <div
      className={classes('planks', styles.board, card && styles.card)}
      style={{ '--letters': text?.length ?? 1 } as CSSProperties}
    >
      <div className={styles.inside}>
        <div className={styles.perch}>
          <Hen className={styles.hen} />
        </div>
        <div className={styles.top}>{children}</div>
        {card ? (
          <p className={`sign ${styles.count}`}>{count}</p>
        ) : (
          <Heading title="Today" className={styles.count}>
            {count}
          </Heading>
        )}
        <div className={styles.again}>
          {lastCount ? (
            <button type="button" className={styles.pill} onClick={() => countNow({ mode: 'sweep' })}>
              <Icon name="camera" size={22} weight={2.4} />
              Count again
            </button>
          ) : (
            <Link to="/" className={styles.pill}>
              <Icon name="camera" size={22} weight={2.4} />
              Not counted yet. Count now
            </Link>
          )}
        </div>
      </div>
    </div>
  )
}
