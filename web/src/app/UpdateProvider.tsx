import { useMemo, type ReactNode } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { NewVersion } from '@/ui/update'

const HOUR = 3_600_000

/** Keeps the app on the phone for use without internet, and knows when a newer version waits. */
export function UpdateProvider({ children }: { children: ReactNode }) {
  const {
    needRefresh: [waiting],
    updateServiceWorker,
  } = useRegisterSW({
    // An app on the home screen can stay open for days, so it looks for a new version by itself.
    onRegisteredSW: (_address, registration) => {
      if (registration) setInterval(() => void registration.update().catch(() => {}), HOUR)
    },
  })
  const version = useMemo(
    () => (waiting ? { use: () => void updateServiceWorker() } : null),
    [waiting, updateServiceWorker],
  )
  return <NewVersion value={version}>{children}</NewVersion>
}
