import { useSync } from '@/data'
import { Button } from '@/ui/Button'
import { Notice } from '@/ui/Notice'
import { useNow } from '@/ui/useNow'
import { syncSentence } from './syncWords'
import { useSaving } from './useSaving'

/** Says why the records are not on their way to the account, with the one thing to do about it. */
export function ProblemNotice({ boxed }: { boxed?: boolean }) {
  const sync = useSync()
  const now = useNow()
  const { busy, run } = useSaving()
  const gone = sync.state === 'gone'
  return (
    <Notice
      icon={gone ? 'warning' : 'offline'}
      boxed={boxed}
      action={
        <Button look="plain" small disabled={busy} onClick={() => void run(sync.syncNow)}>
          {gone ? 'Take it off this phone' : 'Try again'}
        </Button>
      }
    >
      {syncSentence(sync, now)}
    </Notice>
  )
}
