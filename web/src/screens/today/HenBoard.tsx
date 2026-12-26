import type { CSSProperties, ReactNode } from 'react'
import { classes } from '@/ui/classes'
import { Hen } from '@/ui/Hen'
import { number } from '@/ui/words'
import styles from './HenBoard.module.css'

/** The painted board with the white hen: the top of the page on a phone, a card on a laptop. */
export function HenBoard({ total, card, children }: { total: number; card?: boolean; children: ReactNode }) {
  const letters = { '--letters': number(total).length } as CSSProperties
  return (
    <div className={classes('planks', styles.board, card && styles.card)} style={letters}>
      <Hen className={styles.hen} />
      <div className={styles.inside}>{children}</div>
    </div>
  )
}
