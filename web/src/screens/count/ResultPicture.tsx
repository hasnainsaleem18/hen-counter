import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type Dispatch,
  type KeyboardEvent,
  type MouseEvent,
} from 'react'
import type { CountResult } from '@/counter/types'
import { RoundButton } from '@/ui/Button'
import { classes } from '@/ui/classes'
import { Icon } from '@/ui/Icon'
import type { CountEvent, Mark, Place, Tally } from './machine'
import { PictureView } from './PictureView'
import { PlaceMenu } from './PlaceMenu'
import { answersFor } from './answers'
import { useZoom } from './useZoom'
import styles from './ResultPicture.module.css'

interface Props {
  result: CountResult
  tally: Tally
  /** Just counted: the dots appear from left to right. */
  fresh: boolean
  dispatch: Dispatch<CountEvent>
}

/** How far from a dot a finger may land, in pixels on the screen. */
const REACH = 20

/** The menu that is open: at a dot, or at an empty place of the picture. */
interface Open {
  mark: Mark | null
  place: Place
  x: number
  y: number
  upwards: boolean
}

const nameOf = (mark: Mark) => `${mark.kind === 'hen' ? 'Hen' : 'Egg'}${mark.sure ? '' : ', not sure'}`
const at = ({ x, y }: Place): CSSProperties => ({ left: `${x * 100}%`, top: `${y * 100}%` })

/** The whole shed in one picture, with a very small dot on each hen. Every dot, and every empty place, can be tapped. */
export function ResultPicture({ result, tally, fresh, dispatch }: Props) {
  const frame = useRef<HTMLDivElement>(null)
  const surface = useRef<HTMLDivElement>(null)
  const { box, zoom, canGrow, canShrink, grow, shrink } = useZoom()
  const [open, setOpen] = useState<Open | null>(null)
  const [reached, setReached] = useState<number | null>(null)
  const [moreToSee, setMoreToSee] = useState(false)
  const close = useCallback(() => setOpen(null), [])

  const marks = [...tally.marks].sort((a, b) => a.x - b.x)
  /** The one dot that the tab key stops at. The arrow keys go from dot to dot. */
  const current = marks.find((mark) => mark.id === reached) ?? marks[0]
  const { width, height } = result.picture

  useEffect(() => {
    const element = box.current
    if (!element) return
    const look = () => setMoreToSee(element.scrollLeft < 24 && element.scrollWidth > element.clientWidth + 24)
    const watch = new ResizeObserver(look)
    watch.observe(element)
    element.addEventListener('scroll', look, { passive: true })
    return () => {
      watch.disconnect()
      element.removeEventListener('scroll', look)
    }
  }, [box])

  const openAt = (mark: Mark | null, place: Place) => {
    const around = frame.current?.getBoundingClientRect()
    const picture = surface.current?.getBoundingClientRect()
    if (!around || !picture) return
    const x = picture.left + place.x * picture.width - around.left
    const y = picture.top + place.y * picture.height - around.top
    setOpen({ mark, place, x, y, upwards: y > around.height * 0.6 })
  }

  const tap = (event: MouseEvent) => {
    if (open) return close()
    const button = (event.target as Element).closest<HTMLElement>('[data-mark]')
    const picture = surface.current?.getBoundingClientRect()
    if (!picture) return
    const place = {
      x: (event.clientX - picture.left) / picture.width,
      y: (event.clientY - picture.top) / picture.height,
    }
    const distance = (mark: Mark) => Math.hypot((mark.x - place.x) * picture.width, (mark.y - place.y) * picture.height)
    const nearest = marks.toSorted((a, b) => distance(a) - distance(b))[0]
    const mark = button
      ? marks.find(({ id }) => id === Number(button.dataset.mark))
      : nearest && distance(nearest) <= REACH
        ? nearest
        : undefined
    openAt(mark ?? null, mark ?? place)
  }

  const walk = (event: KeyboardEvent) => {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key]
    if (!by || !current) return
    event.preventDefault()
    const next = marks[marks.indexOf(current) + by]
    if (!next) return
    setReached(next.id)
    surface.current?.querySelector<HTMLElement>(`[data-mark="${next.id}"]`)?.focus()
  }

  const options = open?.mark
    ? answersFor(open.mark).map(({ to, words }) => ({ words, event: { do: 'change', id: open.mark!.id, to } as const }))
    : open
      ? (['hen', 'egg'] as const).map((kind) => ({
          words: kind === 'hen' ? 'Add a hen here' : 'Add an egg here',
          event: { do: 'add', kind, ...open.place } as const,
        }))
      : []

  return (
    <div ref={frame} className={styles.frame}>
      <div
        ref={box}
        className={styles.box}
        tabIndex={-1}
        role="region"
        aria-label="Wide picture of the shed with a dot on each hen"
        onScroll={open ? close : undefined}
      >
        <div
          ref={surface}
          data-picture
          className={classes(styles.surface, height > width * 1.6 && styles.tall)}
          style={{ '--zoom': zoom, aspectRatio: `${width} / ${height}` } as CSSProperties}
          onClick={tap}
        >
          <PictureView picture={result.picture} className={styles.picture} />
          {tally.rings.map((ring, i) => (
            <span key={i} className={styles.ring} style={at(ring)} />
          ))}
          <div role="group" aria-label="Hens and eggs, from left to right" onKeyDown={walk}>
            {marks.map((mark) => (
              <button
                key={mark.id}
                type="button"
                data-mark={mark.id}
                aria-label={nameOf(mark)}
                tabIndex={mark === current ? 0 : -1}
                className={classes(styles.dot, fresh && styles.fresh, open?.mark?.id === mark.id && styles.chosen)}
                data-kind={mark.sure ? mark.kind : 'unsure'}
                style={{ ...at(mark), animationDelay: fresh ? `${(0.2 + mark.x * 2.6).toFixed(2)}s` : undefined }}
              />
            ))}
          </div>
          {open && !open.mark && <span className={styles.cross} style={at(open.place)} />}
        </div>
      </div>

      {moreToSee && (
        <div className={styles.slide} aria-hidden="true">
          Slide to see all
          <Icon name="right" size={20} />
        </div>
      )}
      <div className={styles.zoom}>
        <RoundButton icon="minus" label="Smaller picture" look="shade" disabled={!canShrink} onClick={shrink} />
        <RoundButton icon="plus" label="Larger picture" look="shade" disabled={!canGrow} onClick={grow} />
      </div>

      {open && (
        <PlaceMenu
          label={open.mark ? nameOf(open.mark) : 'Add here'}
          x={open.x}
          y={open.y}
          upwards={open.upwards}
          onClose={close}
          options={options.map(({ words, event }) => ({
            words,
            choose: () => {
              dispatch(event)
              close()
              box.current?.focus({ preventScroll: true })
            },
          }))}
        />
      )}
    </div>
  )
}
