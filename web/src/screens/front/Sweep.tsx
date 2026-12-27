import { useEffect, useState, type CSSProperties } from 'react'
import { Button } from '@/ui/Button'
import { drawing, eggs, hens, unsureHens } from '../count/drawn-shed'
import { DrawnDots } from './DrawnDots'
import styles from './Sweep.module.css'

const DURATION = 5200
const allHens = [...hens, ...unsureHens]
const upTo = (places: [number, number][], seen: number) => places.filter(([x]) => x <= seen * drawing.width).length

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** What the app does, shown: light moves over the shed, each hen gets a dot and the number grows. */
export function Sweep() {
  // 0 is the left wall and 1 is the right wall.
  const [seen, setSeen] = useState(() => (still() ? 1 : 0))
  const [round, setRound] = useState(0)

  useEffect(() => {
    if (still()) return
    let next = 0
    let began: number | null = null
    const step = (now: number) => {
      began ??= now
      const part = Math.min(1, (now - began) / DURATION)
      setSeen(part)
      if (part < 1) next = requestAnimationFrame(step)
    }
    next = requestAnimationFrame(step)
    return () => cancelAnimationFrame(next)
  }, [round])

  return (
    <div className={styles.shed} style={{ '--seen': seen } as CSSProperties}>
      <div
        role="img"
        aria-label={`A drawn shed with a dot on each of its ${allHens.length} hens and ${eggs.length} eggs`}
      >
        <div className={styles.wall}>
          <img src={drawing.src} alt="" />
          <DrawnDots className={styles.dots} />
          <div className={styles.dark} />
        </div>
        <div className={styles.board}>
          <span>
            <b>{upTo(allHens, seen)}</b> hens
          </span>
          <span>
            <b>{upTo(eggs, seen)}</b> eggs
          </span>
        </div>
      </div>
      <Button small className={styles.again} onClick={() => setRound(round + 1)}>
        Show again
      </Button>
    </div>
  )
}
