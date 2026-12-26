import type { Progress } from '@/counter/types'
import { Button } from '@/ui/Button'
import { Heading } from '@/ui/Heading'
import { Icon } from '@/ui/Icon'
import { PictureView } from './PictureView'
import { progressWords } from './progressWords'
import styles from './Counting.module.css'

export function Counting({ progress, onCancel }: { progress: Progress | null; onCancel(): void }) {
  const { now, far, part } = progressWords(progress)
  const percent = Math.round(part * 100)
  const preview = progress?.step === 'counting' ? progress.preview : null
  return (
    <div className={styles.counting}>
      <PictureView picture={preview} className={styles.preview} />
      <main className={`planks ${styles.panel}`}>
        <Heading title="Counting" takeFocus className={styles.title}>
          Counting
        </Heading>
        <div className={styles.words}>
          <span>{now}</span>
          <span className={styles.far}>{far}</span>
        </div>
        <div
          role="progressbar"
          aria-label="Counting"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuetext={far ? `${now}. ${far}` : now}
          className={styles.track}
        >
          <div className={styles.done} style={{ width: `${percent}%` }} />
        </div>
        <p className={styles.promise}>
          <Icon name="lock" size={26} />
          <span>Your video stays on this phone. Only the numbers are saved.</span>
        </p>
        <Button look="glass" onClick={onCancel}>
          Cancel
        </Button>
      </main>
    </div>
  )
}
