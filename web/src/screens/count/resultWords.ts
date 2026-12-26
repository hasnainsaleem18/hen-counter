import type { CountResult } from '@/counter/types'
import { countOf, number } from '@/ui/words'
import type { Mark } from './machine'

/** What the number means next to the hens that live here. */
export function seenWords(seen: number, total: number): { head: string; note: string } {
  const head = `of ${countOf(total, 'hen')} seen`
  if (seen === total) return { head, note: 'All your hens are here.' }
  if (seen > total) return { head, note: `${number(seen - total)} more than your total.` }
  const left = total - seen
  return {
    head,
    note: `${number(left)} not seen. Look in the baskets and behind the drinker.`,
  }
}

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
  if (tooFast) return 'The phone moved too fast in one place, so some hens may be missing. Count again, slower.'
  return null
}
