import { useCallback, useState, type ReactNode } from 'react'
import { useBeforeUnload, useBlocker } from 'react-router'
import { Button } from '@/ui/Button'
import { Sheet } from '@/ui/Sheet'
import { countOf } from '@/ui/words'
import { eggsIn, hensIn, type Tally } from './machine'

/** Goes with the way to the next page after a count was saved, so that nobody is asked about it. */
export const savedCount = { countSaved: true }
const isSaved = (state: unknown) => typeof state === 'object' && state !== null && 'countSaved' in state

interface Props {
  tally: Tally
  /** askFirst: do this only when the person agrees to lose the count. */
  children(askFirst: (thenDo: () => void) => void): ReactNode
}

/** Asks before a count that was not saved is thrown away: by a button, by going to another page, or by going back. */
export function KeepCount({ tally, children }: Props) {
  const [waiting, setWaiting] = useState<{ thenDo(): void } | null>(null)
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      currentLocation.pathname !== nextLocation.pathname && !isSaved(nextLocation.state),
  )
  useBeforeUnload(useCallback((event) => event.preventDefault(), []))

  const keep = () => {
    setWaiting(null)
    if (blocker.state === 'blocked') blocker.reset()
  }
  const throwAway = () => {
    setWaiting(null)
    if (blocker.state === 'blocked') blocker.proceed()
    else waiting?.thenDo()
  }
  const eggs = eggsIn(tally)
  const what = eggs > 0 ? `${countOf(hensIn(tally), 'hen')} and ${countOf(eggs, 'egg')}` : countOf(hensIn(tally), 'hen')

  return (
    <>
      {children((thenDo) => setWaiting({ thenDo }))}
      {(waiting || blocker.state === 'blocked') && (
        <Sheet title="Throw away this count?" onClose={keep}>
          <p>{what} counted, not saved yet.</p>
          <Button look="main" onClick={keep}>
            Keep it
          </Button>
          <Button onClick={throwAway}>Throw it away</Button>
        </Sheet>
      )}
    </>
  )
}
