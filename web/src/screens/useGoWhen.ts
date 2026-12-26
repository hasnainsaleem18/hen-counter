import { useEffect } from 'react'
import { useNavigate } from 'react-router'

/**
 * Goes to another page as soon as something is true. What was saved shows up on the screens a moment after the call that
 * saved it. A page that opens before that finds no shed yet, and would ask for a new one.
 */
export function useGoWhen(ready: boolean, to: string) {
  const navigate = useNavigate()
  useEffect(() => {
    if (ready) void navigate(to, { replace: true })
  }, [ready, to, navigate])
}
