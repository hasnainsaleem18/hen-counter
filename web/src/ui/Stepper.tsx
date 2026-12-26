import type { CSSProperties, ReactNode } from 'react'
import { RoundButton } from './Button'
import { classes } from './classes'
import styles from './Stepper.module.css'

interface Props {
  /** One of what is counted, such as "egg". */
  thing: string
  size?: 'small' | 'middle' | 'large'
  /** How long the number is. A long one is written smaller, so that it stays between the buttons. */
  letters?: number
  /** The plus is the main thing to do here. */
  loud?: boolean
  canLess?: boolean
  canMore?: boolean
  onLess(): void
  onMore(): void
  children: ReactNode
}

/** Minus, a number, plus. */
export function Stepper({
  thing,
  size = 'middle',
  letters = 1,
  loud,
  canLess = true,
  canMore = true,
  onLess,
  onMore,
  children,
}: Props) {
  return (
    <div className={classes(styles.stepper, styles[size])} style={{ '--letters': letters } as CSSProperties}>
      <RoundButton icon="minus" label={`One ${thing} less`} disabled={!canLess} onClick={onLess} />
      <div className={styles.number}>{children}</div>
      <RoundButton
        icon="plus"
        label={`One ${thing} more`}
        look={loud ? 'straw' : 'quiet'}
        disabled={!canMore}
        onClick={onMore}
      />
    </div>
  )
}
