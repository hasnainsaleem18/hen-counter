import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { acceptInvite, lookUpInvite, useSession, useSheds } from '@/data'
import type { InviteInfo, Outcome } from '@/data/types'
import { Button, ButtonLink } from '@/ui/Button'
import { Wrong } from '@/ui/Wrong'
import { PlainPage } from '../PlainPage'
import { useGoWhen } from '../useGoWhen'
import { useSaving } from '../useSaving'
import styles from './JoinPage.module.css'

const mayDo: Record<InviteInfo['role'], string> = {
  owner: 'You can add and change everything.',
  editor: 'You can count the hens, add eggs and change numbers.',
  viewer: 'You can look at the numbers. You cannot change them.',
}

/** The page behind the link that somebody got. */
export function JoinPage() {
  const { token = '' } = useParams()
  const { status } = useSession()
  const { current, choose } = useSheds()
  const { busy, wrong, run } = useSaving()
  const [answer, setAnswer] = useState<Outcome<InviteInfo> | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [joined, setJoined] = useState<string | null>(null)
  useGoWhen(joined !== null && current?.id === joined, '/today')

  useEffect(() => {
    let here = true
    void lookUpInvite(token).then((found) => {
      if (here) setAnswer(found)
    })
    return () => {
      here = false
    }
  }, [token, attempt])

  const join = () =>
    run(async () => {
      const accepted = await acceptInvite(token)
      if (accepted.ok) {
        await choose(accepted.value.id)
        setJoined(accepted.value.id)
      }
      return accepted
    })

  const again = () => {
    setAnswer(null)
    setAttempt(attempt + 1)
  }

  if (!answer || status === 'loading') {
    return (
      <PlainPage title="One moment" hen live>
        <p role="status">Opening your invitation.</p>
      </PlainPage>
    )
  }
  if (!answer.ok) {
    return (
      <PlainPage title="This link did not open" hen live>
        <p role="alert">{answer.message}</p>
        <div className={styles.buttons}>
          <Button look="main" onClick={again}>
            Try again
          </Button>
          <ButtonLink to="/">Go to my shed</ButtonLink>
        </div>
      </PlainPage>
    )
  }

  const { shed, from, role } = answer.value
  const back = `next=${encodeURIComponent(`/join/${token}`)}`
  return (
    <PlainPage title={`Join ${shed}`} sign={shed} intro={`${from} invites you.`} hen live>
      <p className={styles.may}>{mayDo[role]}</p>
      {status === 'signed-in' ? (
        <div className={styles.buttons}>
          <Wrong>{wrong}</Wrong>
          <Button look="main" disabled={busy || joined !== null} onClick={() => void join()}>
            Join
          </Button>
          <Link to="/">Not now</Link>
        </div>
      ) : (
        <div className={styles.buttons}>
          <p>You need an account to join. After that you come back here.</p>
          <ButtonLink look="main" to={`/sign-up?${back}`}>
            Make an account
          </ButtonLink>
          <ButtonLink to={`/sign-in?${back}`}>I have an account</ButtonLink>
        </div>
      )}
    </PlainPage>
  )
}
