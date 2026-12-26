import { useEffect, useState } from 'react'

const EVERY = 30_000

/** The time, for words such as "2 minutes ago". It moves on by itself. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), EVERY)
    return () => clearInterval(timer)
  }, [])
  return now
}
