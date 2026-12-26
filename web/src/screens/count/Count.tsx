import { Frame } from '@/ui/Frame'
import { Camera } from './Camera'
import { CheckHens } from './CheckHens'
import { Counting } from './Counting'
import { KeepCount } from './KeepCount'
import { ProblemScreen } from './Problem'
import { Result } from './Result'
import { Start } from './Start'
import { useCount } from './useCount'

/** The count page. One address, one step after the other: start, record, count, result, check. */
export function Count() {
  const { state, dispatch, count, close } = useCount()

  switch (state.step) {
    case 'idle':
      return (
        <Frame>
          <Start onRecord={(mode) => dispatch({ do: 'start', mode })} onFile={(file) => void count({ file })} />
        </Frame>
      )
    case 'preparing':
    case 'recording':
      return (
        <Camera
          mode={state.mode}
          now={state.step === 'recording' ? state.now : null}
          ready={state.step === 'recording'}
          dispatch={dispatch}
          onTaken={(taken) => void count({ taken })}
          onStop={close}
        />
      )
    case 'counting':
      return <Counting progress={state.progress} onCancel={close} />
    case 'problem':
      return (
        <Frame>
          <ProblemScreen
            problem={state.problem}
            onAgain={() => {
              if ('mode' in state.again) dispatch({ do: 'start', mode: state.again.mode })
              else void count(state.again)
            }}
            onFile={(file) => void count({ file })}
            onClose={close}
          />
        </Frame>
      )
    case 'result':
    case 'checking':
      return (
        <Frame busy>
          <KeepCount tally={state.tally}>
            {(askFirst) =>
              state.step === 'checking' ? (
                <CheckHens state={state} dispatch={dispatch} />
              ) : (
                <Result
                  state={state}
                  dispatch={dispatch}
                  onClose={() => askFirst(close)}
                  onAgain={() => askFirst(() => dispatch({ do: 'start', mode: 'sweep' }))}
                />
              )
            }
          </KeepCount>
        </Frame>
      )
  }
}
