import { describe, expect, it } from 'vitest'
import type { HenRecord, LogLine, Snapshot } from '@/data/types'
import { canUndo, changeWords, recordWords, who } from './describe'

const snap = (kind: Snapshot['kind'], n: number, byHand = 0): Snapshot => ({
  kind,
  n,
  byHand,
  day: '2026-12-25',
  at: 1,
})
const line = (more: Partial<LogLine>): LogLine => ({
  id: 'a',
  shedId: 's',
  recordId: 'r',
  action: 'edit',
  before: null,
  after: null,
  undoes: null,
  by: 'u2',
  byName: 'Sara',
  at: 1,
  rev: 1,
  ...more,
})

describe('what was saved', () => {
  it('has a sentence for every kind of record', () => {
    expect(recordWords(snap('start', 58))).toBe('58 hens added to the total')
    expect(recordWords(snap('new', 1))).toBe('1 new hen')
    expect(recordWords(snap('new', 3))).toBe('3 new hens')
    expect(recordWords(snap('died', 1))).toBe('1 hen died')
    expect(recordWords(snap('found', 2))).toBe('2 hens found')
    expect(recordWords(snap('count', 58))).toBe('Counted 58 hens')
    expect(recordWords(snap('count', 58, 1))).toBe('Counted 57, and 1 added by hand')
    expect(recordWords(snap('eggs', 38))).toBe('38 eggs')
    expect(recordWords(snap('eggs', -2))).toBe('2 eggs taken away')
  })
})

describe('who changed what', () => {
  it('says from what to what', () => {
    expect(changeWords(line({ before: snap('eggs', 36), after: snap('eggs', 38) }))).toBe('Eggs changed from 36 to 38')
    expect(changeWords(line({ before: snap('count', 56), after: snap('count', 57) }))).toBe(
      'Count changed from 56 to 57',
    )
  })
  it('says what was deleted and what came back', () => {
    expect(changeWords(line({ action: 'delete', before: snap('died', 1) }))).toBe('Deleted: 1 hen died')
    expect(changeWords(line({ action: 'add', after: snap('died', 1), undoes: 'b' }))).toBe('Brought back: 1 hen died')
    expect(changeWords(line({ action: 'delete', before: snap('new', 2), undoes: 'b' }))).toBe('Taken back: 2 new hens')
    expect(changeWords(line({ action: 'add', after: snap('eggs', -3), undoes: 'b' }))).toBe('Taken back: 3 eggs')
  })
  it('says that a change was changed back', () => {
    expect(changeWords(line({ before: snap('eggs', 38), after: snap('eggs', 36), undoes: 'b' }))).toBe(
      'Eggs changed back from 38 to 36',
    )
  })
})

describe('undo', () => {
  it('is not offered again for a change that was undone, until that undo is undone too', () => {
    const first = line({ id: 'a' })
    const undone = line({ id: 'b', undoes: 'a' })
    const again = line({ id: 'c', undoes: 'b' })
    expect(canUndo(first, [first])).toBe(true)
    expect(canUndo(first, [undone, first])).toBe(false)
    expect(canUndo(undone, [undone, first])).toBe(true)
    expect(canUndo(first, [again, undone, first])).toBe(true)
  })
})

describe('who', () => {
  const record = { by: 'u1', byName: 'Bilal' } as HenRecord
  it('says You for the person who holds the phone', () => {
    expect(who(record, { id: 'u1', name: 'Bilal', email: 'bilal@example.com' })).toBe('You')
    expect(who({ by: null, byName: null }, null)).toBe('You')
  })
  it('names the others', () => {
    expect(who(record, { id: 'u2', name: 'Sara', email: 'sara@example.com' })).toBe('Bilal')
    expect(who({ by: 'u9', byName: null }, null)).toBe('Someone')
  })
})
