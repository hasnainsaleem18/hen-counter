import type { CSSProperties } from 'react'
import { Button } from '@/ui/Button'
import { Heading } from '@/ui/Heading'
import { number } from '@/ui/words'
import styles from './HenNumber.module.css'

interface Props {
  total: number
  /** It is the heading of the page. On a laptop the name of the shed is. */
  heads: boolean
  /** null: this person may only look. */
  onChange: (() => void) | null
}

/** "58 hens live here", painted as large as the board allows. */
export function HenNumber({ total, heads, onChange }: Props) {
  const text = number(total)
  const words = total === 1 ? 'hen lives here' : 'hens live here'
  const inside = (
    <span className={styles.number} style={{ '--letters': text.length } as CSSProperties}>
      {text}
      <span className="spoken"> {words}</span>
    </span>
  )
  return (
    <div className={styles.hens}>
      {heads ? <Heading title="Today">{inside}</Heading> : <p className="sign">{inside}</p>}
      <div className={styles.line}>
        <span aria-hidden="true">{words}</span>
        {onChange && (
          <Button look="words" className={styles.change} aria-label="Change how many hens live here" onClick={onChange}>
            Change
          </Button>
        )}
      </div>
    </div>
  )
}
