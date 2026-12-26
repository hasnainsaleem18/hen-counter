import type { Dispatch } from 'react'
import { useNavigate } from 'react-router'
import { useActions, useToday } from '@/data'
import { Button, RoundButton } from '@/ui/Button'
import { Heading } from '@/ui/Heading'
import { Notice } from '@/ui/Notice'
import { Stepper } from '@/ui/Stepper'
import { number } from '@/ui/words'
import { useSaving } from '../useSaving'
import { savedCount } from './KeepCount'
import { byHand, eggsIn, hensIn, unsureIn, type CountEvent, type CountState } from './machine'
import { ResultPicture } from './ResultPicture'
import { doubtWords, unsureWords } from './resultWords'
import styles from './Result.module.css'

interface Props {
  state: Extract<CountState, { step: 'result' }>
  dispatch: Dispatch<CountEvent>
  onClose(): void
  onAgain(): void
}

export function Result({ state, dispatch, onClose, onAgain }: Props) {
  const { result, tally, past, fresh } = state
  // While the records of the shed are still on their way, it is not known how many eggs of today are saved already.
  const ready = useToday() !== undefined
  const actions = useActions()
  const navigate = useNavigate()
  const { busy, wrong, run } = useSaving()

  const hens = hensIn(tally)
  const eggs = eggsIn(tally)
  const unsure = unsureIn(tally)
  const doubt = doubtWords(result)

  const save = async () => {
    const saved = await run(() => actions.saveCount({ hens, byHand: byHand(tally), eggs }))
    if (saved) await navigate('/today', { state: savedCount })
  }

  return (
    <div className={styles.result}>
      <div className={styles.picture}>
        <ResultPicture result={result} tally={tally} fresh={fresh} dispatch={dispatch} />
        <RoundButton icon="close" label="Close" look="shade" className={styles.close} onClick={onClose} />
        {past.length > 0 && (
          <Button look="ink" small icon="undo" className={styles.undo} onClick={() => dispatch({ do: 'undo' })}>
            Undo
          </Button>
        )}
      </div>

      <div className={styles.side}>
        <main className={styles.main}>
          <Heading title="Result" takeFocus live className={styles.head}>
            <span className={styles.number}>{number(hens)}</span>{' '}
            <span className={styles.words}>{hens === 1 ? 'hen' : 'hens'} seen</span>
          </Heading>

          <ul className={styles.key}>
            <li data-kind="hen">Hen</li>
            <li data-kind="unsure">Not sure</li>
            <li data-kind="egg">Egg</li>
            <li data-kind="ring">Already counted</li>
          </ul>

          {doubt && (
            <Notice icon="warning" boxed>
              {doubt}
            </Notice>
          )}
          {unsure.length > 0 && (
            <button type="button" className={styles.unsure} onClick={() => dispatch({ do: 'check' })}>
              <span>{unsureWords(unsure)}</span>
              <span className={styles.check}>Check</span>
            </button>
          )}

          <div className={styles.rows}>
            <div className={styles.row}>
              <div>
                <h2>Hidden hens I can see</h2>
                <p>Add hens the camera missed</p>
              </div>
              <Stepper
                thing="hidden hen"
                size="small"
                canLess={tally.hidden > 0}
                onLess={() => dispatch({ do: 'hidden', by: -1 })}
                onMore={() => dispatch({ do: 'hidden', by: 1 })}
              >
                <output>{tally.hidden}</output>
              </Stepper>
            </div>
            <div className={styles.row}>
              <h2>Eggs seen</h2>
              <Stepper
                thing="egg"
                size="small"
                canLess={eggs > 0}
                onLess={() => dispatch({ do: 'eggs', by: -1 })}
                onMore={() => dispatch({ do: 'eggs', by: 1 })}
              >
                <output>{eggs}</output>
              </Stepper>
            </div>
          </div>
        </main>

        <div className={styles.foot}>
          {wrong && (
            <p role="alert" className={styles.wrong}>
              {wrong}
            </p>
          )}
          <Button className={styles.again} onClick={onAgain}>
            Count again
          </Button>
          <Button
            look="main"
            icon="check"
            className={styles.save}
            disabled={busy || !ready}
            onClick={() => void save()}
          >
            Save
          </Button>
        </div>
      </div>
    </div>
  )
}
