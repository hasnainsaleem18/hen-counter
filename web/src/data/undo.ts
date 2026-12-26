import { v4 as uuid } from 'uuid'
import { holds, type OpenShed, same, type Write } from './changes.ts'
import { Readable } from './errors.ts'
import { eggSum } from './numbers.ts'
import type { LogLine, Snapshot } from './types.ts'

/** An undo that was itself undone does not count. */
async function isUndone(shed: OpenShed, changeId: string): Promise<boolean> {
  for (const line of await shed.linesUndoing(changeId)) {
    if (!(await isUndone(shed, line.id))) return true
  }
  return false
}

/** Others may have added or taken eggs since, so these eggs are taken away, not everything that came later. */
async function oppositeEggs(shed: OpenShed, line: LogLine, eggs: Snapshot): Promise<Write> {
  const there = Math.max(0, eggSum(await shed.recordsOfDay(eggs.day), eggs.day))
  const n = eggs.n > 0 ? -Math.min(eggs.n, there) : -eggs.n
  if (n === 0) throw new Readable('There are no eggs left to take back on that day.')
  return { recordId: uuid(), data: { ...eggs, n, at: Date.now() }, undoes: line.id }
}

/**
 * The write that takes a change back. Allowed only while the record still holds what this change left in it:
 * otherwise a later change by somebody else would silently disappear.
 */
export async function undoing(shed: OpenShed, changeId: string): Promise<Write> {
  const line = await shed.line(changeId)
  if (!line) throw new Readable('This change could not be found.')
  if (await isUndone(shed, line.id)) throw new Readable('This was already undone.')
  if (!same(holds(await shed.record(line.recordId)), line.after)) {
    throw new Readable('This was changed again later. Undo the later change first.')
  }
  if (line.action === 'add' && line.after?.kind === 'eggs') return oppositeEggs(shed, line, line.after)
  return { recordId: line.recordId, data: line.before, undoes: line.id }
}
