import type { Hint } from '@/counter/types'
import type { Mode } from './machine'

interface HintWords {
  head: string
  more: string
}

const sweep: Record<Hint, HintWords> = {
  good: { head: 'Good', more: 'Keep this speed.' },
  fast: { head: 'Slower', more: 'The picture is blurry. Go back a little.' },
  dark: { head: 'Too dark', more: 'Turn on the light.' },
  blurry: { head: 'Not sharp', more: 'Hold the phone still. Clean the camera.' },
}

export function hintWords(hint: Hint | undefined, mode: Mode): HintWords {
  if (hint === undefined) return { head: 'One moment', more: 'The camera is starting.' }
  if (hint === 'good' && mode === 'picture') return { head: 'Ready', more: 'Get all the hens in the picture.' }
  return sweep[hint]
}
