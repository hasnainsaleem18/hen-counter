import type { Dispatch } from 'react'
import { Button, RoundButton } from '@/ui/Button'
import { Heading } from '@/ui/Heading'
import { CloseUp } from './CloseUp'
import type { Answer, CountEvent, CountState } from './machine'
import styles from './CheckHens.module.css'

interface Props {
  state: Extract<CountState, { step: 'checking' }>
  dispatch: Dispatch<CountEvent>
}

/** One question after the other about the hens and eggs the counter was not sure about. */
export function CheckHens({ state, dispatch }: Props) {
  const { result, tally, queue, at, past, firstPast } = state
  const mark = tally.marks.find(({ id }) => id === queue[at])
  if (!mark) return null
  const hen = mark.kind === 'hen'
  const question = hen ? 'Is this a hen?' : 'Is this an egg?'
  const answer = (to: Answer) => dispatch({ do: 'answer', to })
  const place = `${at + 1} of ${queue.length}`

  return (
    <div className={styles.checking}>
      <div className={styles.picture}>
        <CloseUp picture={result.picture} mark={mark} />
        <RoundButton
          icon="left"
          label="Back to the result"
          look="shade"
          className={styles.back}
          onClick={() => dispatch({ do: 'back' })}
        />
        <div className={styles.place}>{place}</div>
      </div>
      <main className={styles.main}>
        <div>
          {/* A new heading for each question, so that a screen reader says it again. */}
          <Heading key={at} title="Check" takeFocus className={styles.question}>
            {question}
            <span className="spoken">, {place}</span>
          </Heading>
          <p className={styles.more}>Your answer changes the count at once.</p>
        </div>
        <div className={styles.answers}>
          <Button look="main" icon="check" onClick={() => answer(mark.kind)}>
            Yes, count it
          </Button>
          <Button icon="close" onClick={() => answer('nothing')}>
            {hen ? 'No, not a hen' : 'No, not an egg'}
          </Button>
          {hen ? (
            <Button icon="undo" onClick={() => answer('repeat')}>
              Same hen, already counted
            </Button>
          ) : (
            <Button icon="count" onClick={() => answer('hen')}>
              It is a hen
            </Button>
          )}
        </div>
        <div className={styles.foot}>
          <Button
            look="words"
            icon="undo"
            disabled={past.length === firstPast}
            onClick={() => dispatch({ do: 'undo' })}
          >
            Undo
          </Button>
          <Button look="words" className={styles.skip} onClick={() => dispatch({ do: 'back' })}>
            Skip the rest
          </Button>
        </div>
      </main>
    </div>
  )
}
