import type { HenRecord } from '@/data/types'
import { countOf, number } from '@/ui/words'

/** One count as a person would say it. */
export const countWords = ({ n, byHand }: Pick<HenRecord, 'n' | 'byHand'>) =>
  byHand > 0 ? `Counted ${number(n - byHand)}, and ${number(byHand)} added by hand` : `Counted ${countOf(n, 'hen')}`
