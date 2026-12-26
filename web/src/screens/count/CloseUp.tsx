import type { CSSProperties } from 'react'
import type { Mark } from './machine'
import { PictureView } from './PictureView'
import styles from './CloseUp.module.css'

/** The circle takes this much of the longer side of the frame, in percent. */
const CIRCLE = 50
/** Room around the hen inside the circle, and the smallest part of the picture that is worth showing. */
const ROOM = 1.35
const SMALLEST = 0.06

/** One hen from the result picture, large, with the light on it. In the middle, unless the picture ends there. */
export function CloseUp({ picture, mark }: { picture: HTMLCanvasElement; mark: Mark }) {
  const { width, height } = picture
  const size = Math.max(mark.w * width, mark.h * height, SMALLEST * height) * ROOM
  // The picture always fills the frame, so a very large hen gets a larger circle instead.
  const scale = Math.max(CIRCLE / size, 100 / Math.min(width, height))
  const place = {
    '--x': mark.x,
    '--y': mark.y,
    '--wide': width * scale,
    '--high': height * scale,
    '--light': size * scale,
  } as CSSProperties

  return (
    <div className={styles.closeUp} style={place} role="img" aria-label="One place of the picture, close up">
      <PictureView picture={picture} className={styles.picture} />
      <div className={styles.light} />
    </div>
  )
}
