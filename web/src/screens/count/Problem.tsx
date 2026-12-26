import type { CounterProblem } from '@/counter/types'
import { Button, FileButton } from '@/ui/Button'
import { Heading } from '@/ui/Heading'
import styles from './Problem.module.css'
import { problemWords } from './problemWords'

interface Props {
  problem: CounterProblem
  onAgain(): void
  onFile(file: File): void
  onClose(): void
}

/** What went wrong and what to do now. */
export function ProblemScreen({ problem, onAgain, onFile, onClose }: Props) {
  const { title, more, best } = problemWords(problem, navigator.userAgent)
  const file = (main: boolean) => (
    <FileButton look={main ? 'main' : 'glass'} icon="film" accept="video/*,image/*" onFile={onFile}>
      Saved video or photo
    </FileButton>
  )
  return (
    <main className={`planks ${styles.problem}`}>
      <div role="alert">
        <Heading title={title} takeFocus className={styles.title}>
          {title}
        </Heading>
        <p className={styles.more}>{more}</p>
      </div>
      <div className={styles.buttons}>
        {best === 'file' && file(true)}
        <Button look={best === 'again' ? 'main' : 'glass'} onClick={onAgain}>
          Try again
        </Button>
        {best === 'again' && file(false)}
        <Button look="words" onClick={onClose}>
          Back
        </Button>
      </div>
    </main>
  )
}
