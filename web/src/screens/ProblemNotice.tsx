import { useSheds, useSync } from '@/data'
import { Button } from '@/ui/Button'
import { Notice } from '@/ui/Notice'
import { useNow } from '@/ui/useNow'
import { syncSentence } from './syncWords'
import { useProblem } from './useProblem'
import { useSaving } from './useSaving'

/** Says why records do not reach the family, with the one thing to do about it. */
export function ProblemNotice({ boxed }: { boxed?: boolean }) {
  const problem = useProblem()
  const sync = useSync()
  const { current } = useSheds()
  const now = useNow()
  const { busy, run } = useSaving()
  if (!problem) return null
  const removed = problem === 'removed'
  return (
    <Notice
      icon={removed ? 'person' : 'offline'}
      boxed={boxed}
      action={
        <Button look="plain" small disabled={busy} onClick={() => void run(sync.syncNow)}>
          {removed ? 'Take it off this phone' : 'Try again'}
        </Button>
      }
    >
      {removed ? `You cannot open ${current?.name} any more. The owner removed you.` : syncSentence(sync, now)}
    </Notice>
  )
}
