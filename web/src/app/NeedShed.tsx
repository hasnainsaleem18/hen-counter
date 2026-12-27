import { lazy, Suspense, useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router'
import { useSession, useSheds } from '@/data'
import { Waiting } from '@/ui/Waiting'

const FrontPage = lazy(async () => ({ default: (await import('@/screens/front/FrontPage')).FrontPage }))

/**
 * The pages about a shed. Without one, the front page tells a new visitor what this is. The other addresses lead to
 * setting up a shed, or to signing in again after signing out.
 */
export function NeedShed() {
  const { status } = useSession()
  const { loading, current } = useSheds()
  const atFront = useLocation().pathname === '/'
  const [hadAccount, setHadAccount] = useState(false)
  if (!hadAccount && (status === 'signed-in' || status === 'expired')) setHadAccount(true)

  if (current) return <Outlet />
  if (loading || status === 'loading') return <Waiting title="Hen counter" />
  if (hadAccount && status === 'guest') return <Navigate to="/sign-in" replace />
  if (!atFront) return <Navigate to="/new-shed" replace />
  return (
    <Suspense>
      <FrontPage />
    </Suspense>
  )
}
