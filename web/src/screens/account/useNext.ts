import { useSearchParams } from 'react-router'

/** Only addresses inside the app: one slash, then a letter. Anything else could lead to somebody else's site. */
const inside = /^\/([a-z][\w\-/?=%&.]*)?$/i

/** Where to go after signing in, and how to hand that on to the page next to it. */
export function useNext() {
  const [params] = useSearchParams()
  const asked = params.get('next')
  const next = asked && inside.test(asked) ? asked : null
  return {
    next: next ?? '/',
    keep: (path: string) => (next ? `${path}?next=${encodeURIComponent(next)}` : path),
  }
}
