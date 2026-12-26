import type { CountResult } from '@/counter/types'
import { countOf } from '@/ui/words'
import type { Mark } from './machine'

export function unsureWords(marks: Mark[]): string {
  const hens = marks.filter((mark) => mark.kind === 'hen').length
  const eggs = marks.length - hens
  const what = [hens > 0 && countOf(hens, 'hen'), eggs > 0 && countOf(eggs, 'egg')].filter(Boolean).join(' and ')
  return `${what} it was not sure about`
}

/** Why the number may be too low, when the pictures were not good. */
export function doubtWords({ tooFast, quality }: Pick<CountResult, 'tooFast' | 'quality'>): string | null {
  if (quality === 'dark') return 'It was too dark to trust this number. Turn on the light and count again.'
  if (quality === 'blurry') return 'The picture was not sharp. Clean the camera and count again.'
  if (tooFast)
    return 'The phone moved too fast in one place, so it may not have seen all the hens. Count again, slower.'
  return null
}
