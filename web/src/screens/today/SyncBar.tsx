import { Link } from 'react-router'
import { useSession, useSync } from '@/data'
import { Notice } from '@/ui/Notice'
import { useNow } from '@/ui/useNow'
import { ProblemNotice } from '../ProblemNotice'
import { syncSentence } from '../syncWords'

/** Shown only when the records are not on their way to the account. */
export function SyncBar() {
  const { status } = useSession()
  const sync = useSync()
  const now = useNow()
  if (status === 'expired') {
    return (
      <Notice icon="person" action={<Link to="/sign-in?next=/today">Sign in</Link>}>
        Sign in again, so that your changes can be sent.
      </Notice>
    )
  }
  if (sync.state === 'problem' || sync.state === 'gone') return <ProblemNotice />
  if (sync.state !== 'offline') return null
  return <Notice icon="offline">{syncSentence(sync, now)}</Notice>
}
