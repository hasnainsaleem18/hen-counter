import type { HenRecord, LogLine, RecordKind, Snapshot, User } from '@/data/types'
import { countOf, number } from '@/ui/words'

/** One record as a person would say it. */
export function recordWords({ kind, n, byHand }: Pick<Snapshot, 'kind' | 'n' | 'byHand'>): string {
  switch (kind) {
    case 'start':
      return `${countOf(n, 'hen')} added to the total`
    case 'new':
      return countOf(n, 'new hen')
    case 'died':
      return `${countOf(n, 'hen')} died`
    case 'found':
      return `${countOf(n, 'hen')} found`
    case 'count':
      return byHand > 0
        ? `Counted ${number(n - byHand)}, and ${number(byHand)} added by hand`
        : `Counted ${countOf(n, 'hen')}`
    case 'eggs':
      return n < 0 ? `${countOf(-n, 'egg')} taken away` : countOf(n, 'egg')
  }
}

const names: Record<RecordKind, string> = {
  start: 'Total',
  new: 'New hens',
  died: 'Hens that died',
  found: 'Hens found',
  count: 'Count',
  eggs: 'Eggs',
}

/** One line of "Who changed what". */
export function changeWords({ before, after, undoes }: LogLine): string {
  const undo = undoes !== null
  if (before && after) {
    return `${names[after.kind]} changed ${undo ? 'back ' : ''}from ${number(before.n)} to ${number(after.n)}`
  }
  if (before) return `${undo ? 'Taken back' : 'Deleted'}: ${recordWords(before)}`
  if (!after) return ''
  if (undo && after.kind === 'eggs' && after.n < 0) return `Taken back: ${countOf(-after.n, 'egg')}`
  return undo ? `Brought back: ${recordWords(after)}` : recordWords(after)
}

const isUndone = (id: string, lines: LogLine[]): boolean =>
  lines.some((line) => line.undoes === id && !isUndone(line.id, lines))

/** False when it was already taken back. */
export const canUndo = (line: LogLine, lines: LogLine[]) => !isUndone(line.id, lines)

/** "You" for the person who holds the phone. Records without a name were made on this phone. */
export function who({ by, byName }: Pick<HenRecord, 'by' | 'byName'>, user: User | null): string {
  if ((by === null && byName === null) || (user && by === user.id)) return 'You'
  return byName ?? 'Someone'
}

/** The same where only the name is known. */
export const whoIs = (name: string | null, user: User | null) => (name === null || name === user?.name ? 'You' : name)
