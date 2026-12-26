import { useState } from 'react'
import { useSession } from '@/data'
import { Button } from '@/ui/Button'
import { Sheet } from '@/ui/Sheet'
import { Wrong } from '@/ui/Wrong'
import { useSaving } from '../useSaving'

/**
 * Signing out takes the records off this phone. When something was not sent yet, that is said first. Without the sheds
 * the app goes to the sign in page by itself.
 */
export function SignOutSheet({ sheds, onClose }: { sheds: number; onClose(): void }) {
  const { signOut } = useSession()
  const { busy, wrong, run } = useSaving()
  const [refused, setRefused] = useState(false)

  const leave = async (force: boolean) => {
    if (!(await run(() => signOut(force)))) setRefused(true)
  }
  return (
    <Sheet title="Sign out?" onClose={onClose}>
      <p>
        Your {sheds === 1 ? 'shed stays' : 'sheds stay'} in your account and {sheds === 1 ? 'leaves' : 'leave'} this
        phone. Sign in again to see {sheds === 1 ? 'it' : 'them'}.
      </p>
      <Wrong>{wrong}</Wrong>
      {refused ? (
        <>
          <Button look="main" onClick={onClose}>
            Stay signed in
          </Button>
          <Button disabled={busy} onClick={() => void leave(true)}>
            Sign out anyway
          </Button>
        </>
      ) : (
        <>
          <Button look="main" disabled={busy} onClick={() => void leave(false)}>
            Sign out
          </Button>
          <Button onClick={onClose}>Stay signed in</Button>
        </>
      )}
    </Sheet>
  )
}
