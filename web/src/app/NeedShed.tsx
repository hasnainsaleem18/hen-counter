import { useState } from 'react'
import { Navigate, Outlet } from 'react-router'
import { useSession, useSheds } from '@/data'
import { Waiting } from '@/ui/Waiting'

/** The pages about a shed. Without one, the first thing to do is to set it up, or to sign in again after signing out. */
export function NeedShed() {
  const { status } = useSession()
  const { loading, current } = useSheds()
  const [hadAccount, setHadAccount] = useState(false)
  if (!hadAccount && (status === 'signed-in' || status === 'expired')) setHadAccount(true)

  if (current) return <Outlet />
  if (loading || status === 'loading') return <Waiting title="Hen counter" />
  return <Navigate to={hadAccount && status === 'guest' ? '/sign-in' : '/new-shed'} replace />
}
