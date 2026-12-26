import { number } from '@/ui/words'

/** Today next to yesterday. */
export function eggWords(today: number, yesterday: number): string {
  if (today === 0) return yesterday === 0 ? 'None saved yet' : `${number(yesterday)} yesterday`
  const more = today - yesterday
  if (more === 0) return 'Same as yesterday'
  return `${number(Math.abs(more))} ${more > 0 ? 'more' : 'fewer'} than yesterday`
}
