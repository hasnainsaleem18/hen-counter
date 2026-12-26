import { useEffect, useEffectEvent, useRef, useState, type CSSProperties, type Dispatch } from 'react'
import { report } from '@/alerts'
import type { Recording, RecordingState, Taken } from '@/counter/types'
import { RoundButton } from '@/ui/Button'
import { classes } from '@/ui/classes'
import { problemIn, theCounter } from './counter'
import { hintWords } from './hintWords'
import type { CountEvent, Mode } from './machine'
import styles from './Camera.module.css'

interface Props {
  mode: Mode
  now: RecordingState | null
  ready: boolean
  dispatch: Dispatch<CountEvent>
  onTaken(taken: Taken): void
  onStop(): void
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

/** The camera, over the whole screen. */
export function Camera({ mode, now, ready, dispatch, onTaken, onStop }: Props) {
  const video = useRef<HTMLVideoElement>(null)
  const [recording, setRecording] = useState<Recording | null>(null)
  const [wide, setWide] = useState(false)
  const [switching, setSwitching] = useState(false)

  const hand = useEffectEvent(onTaken)

  useEffect(() => {
    const stop = new AbortController()
    const record = async (element: HTMLVideoElement) => {
      try {
        const started = await theCounter().record({
          mode,
          video: element,
          signal: stop.signal,
          onState: (state) => dispatch({ do: 'seen', now: state }),
        })
        if (!stop.signal.aborted) {
          setRecording(started)
          setWide(started.wide)
          dispatch({ do: 'camera-ready' })
        }
        const pictures = await started.taken
        if (!stop.signal.aborted) hand(pictures)
      } catch (error) {
        if (stop.signal.aborted) return
        report(error)
        dispatch({ do: 'failed', problem: problemIn(error, 'camera-did-not-start'), again: { mode } })
      }
    }
    if (video.current) void record(video.current)
    return () => stop.abort()
  }, [mode, dispatch])

  const switchLens = async (to: Recording) => {
    setSwitching(true)
    try {
      await to.setWide(!wide)
      setWide(to.wide)
    } catch (error) {
      report(error)
      dispatch({ do: 'failed', problem: problemIn(error, 'camera-did-not-start'), again: { mode } })
    } finally {
      setSwitching(false)
    }
  }

  const { head, more } = hintWords(now?.hint, mode)
  const good = now === null || now.hint === 'good'
  const along = Math.round((now?.along ?? 0) * 100)
  const sweeping = mode === 'sweep'

  return (
    <main className={styles.camera}>
      <h1 className="spoken">{sweeping ? 'Recording the hens' : 'Taking a picture'}</h1>
      <video ref={video} className={styles.video} muted playsInline />
      <div className={styles.head}>
        <RoundButton icon="close" label="Stop and go back" look="shade" onClick={onStop} />
        <div role="status" className={classes(styles.hint, !good && styles.bad)}>
          <strong className={`sign ${styles.word}`}>{head}</strong> <span>{more}</span>
        </div>
      </div>

      {sweeping && (
        <div
          className={classes(styles.way, !good && styles.badWay)}
          style={{ '--along': `${along}%` } as CSSProperties}
        >
          <div className={styles.rail}>
            <div className={styles.done} />
            <div className={styles.here} />
          </div>
          <div className={styles.walls}>
            <span>Left wall</span>
            <span>Right wall</span>
          </div>
        </div>
      )}

      <div className={styles.controls}>
        <div className={`sign ${styles.time}`}>{sweeping && clock(now?.seconds ?? 0)}</div>
        <button
          type="button"
          className={styles.finish}
          disabled={!ready || switching}
          onClick={() => recording?.finish()}
        >
          {sweeping ? 'Done' : 'Take'}
        </button>
        <div className={styles.lens}>
          {recording?.canGoWide && (
            <button
              type="button"
              aria-label="Wide camera"
              aria-pressed={wide}
              disabled={switching}
              onClick={() => void switchLens(recording)}
            >
              {wide ? '0.5×' : '1×'}
            </button>
          )}
        </div>
      </div>
    </main>
  )
}
