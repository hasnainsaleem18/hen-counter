import { useEffect, useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import { useSheds, useSync } from '@/data'
import { Button, ButtonLink, FileButton } from '@/ui/Button'
import { Heading } from '@/ui/Heading'
import { Icon } from '@/ui/Icon'
import { useSyncWords } from '../syncWords'
import { theCounter } from './counter'
import { drawing, eggs, hens, unsureHens } from './drawn-shed'
import type { Mode } from './machine'
import { megabytes } from './progressWords'
import styles from './Start.module.css'

interface Props {
  onRecord(mode: Mode): void
  onFile(file: File): void
}

export function Start({ onRecord, onFile }: Props) {
  const { canEdit } = useSheds()
  return (
    <div className={styles.start}>
      <Stage />
      <main className={`planks ${styles.panel}`}>
        <div>
          <Heading title="Count" className={styles.title}>
            Count the hens
          </Heading>
          <p className={styles.how}>
            {canEdit
              ? 'Stand at the door. Move the phone slowly from the left wall to the right wall.'
              : 'You can look at the numbers of this shed. Ask the owner if you want to count and change things too.'}
          </p>
        </div>
        {canEdit ? (
          <div className={styles.buttons}>
            <Button look="main" icon="camera" className={styles.go} onClick={() => onRecord('sweep')}>
              Start counting
            </Button>
            <div className={styles.others}>
              <Button look="glass" icon="count" onClick={() => onRecord('picture')}>
                Take a picture
              </Button>
              <FileButton look="glass" icon="film" accept="video/*,image/*" onFile={onFile}>
                Saved video or photo
              </FileButton>
            </div>
            <GettingReady />
          </div>
        ) : (
          <div className={styles.buttons}>
            <ButtonLink look="main" icon="egg" to="/today">
              See today
            </ButtonLink>
          </div>
        )}
      </main>
    </div>
  )
}

/** The counting model is loaded while the person gets ready. Said only while it loads, which is the first time. */
function GettingReady() {
  const [loading, setLoading] = useState<{ done: number; total: number } | null>(null)
  useEffect(() => {
    let here = true
    theCounter()
      .prepare((progress) => {
        if (here && progress.step === 'loading') setLoading({ done: progress.done, total: progress.total })
      })
      // A counter that cannot load is said when the person counts, with something to do about it.
      .catch(() => {})
      .finally(() => {
        if (here) setLoading(null)
      })
    return () => {
      here = false
    }
  }, [])
  if (!loading || loading.done >= loading.total) return null
  return (
    <p className={styles.ready}>Getting the counter ready, first time only: {megabytes(loading.done, loading.total)}</p>
  )
}

/** What to do, shown: a phone sweeps over the shed and leaves a dot on each hen. */
function Stage() {
  const { current } = useSheds()
  const { icon, short, signIn } = useSyncWords()
  const { state } = useSync()
  const label = (
    <>
      <Icon name={icon} size={20} weight={2.4} className={state === 'saved' ? styles.saved : undefined} />
      <span className={styles.cut}>{short}</span>
    </>
  )
  return (
    <div className={styles.stage}>
      <div className={styles.scene} aria-hidden="true">
        <img className={styles.shed} src={drawing.src} alt="" width={drawing.width} height={drawing.height} />
        <div className={styles.seen}>
          <svg className={styles.shed} viewBox={`0 0 ${drawing.width} ${drawing.height}`}>
            <Dots places={hens} color="var(--hen)" />
            <Dots places={unsureHens} color="var(--unsure)" />
            <Dots places={eggs} color="var(--egg)" />
          </svg>
        </div>
        <div className={styles.phone} />
      </div>
      <Link to="/shed" className={styles.label}>
        <span className={styles.cut}>{current?.name}</span>
        <Icon name="down" size={20} />
      </Link>
      {signIn ? (
        <Link to="/sign-in" className={styles.label}>
          {label}
        </Link>
      ) : (
        <span className={styles.label}>{label}</span>
      )}
    </div>
  )
}

function Dots({ places, color }: { places: [number, number][]; color: string }) {
  return (
    <g style={{ '--dot': color } as CSSProperties} className={styles.dots}>
      {places.map(([x, y]) => (
        <circle key={`${x} ${y}`} cx={x} cy={y} r="8.5" />
      ))}
    </g>
  )
}
