/** The records rules of the old site, copied from its store.js, to compare its files with what this app makes of them. */

interface OldEntry {
  id: string
  at: number
  k: string
  n: number
}

export class OldStore {
  log: OldEntry[] = []
  private readonly laid: Record<string, number> = {}

  private sum(list: OldEntry[], k: string): number {
    return list.filter((e) => e.k === k).reduce((a, e) => a + e.n, 0)
  }

  day(at: number): string {
    const d = new Date(at)
    return (
      d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
    )
  }

  total(): number {
    return this.sum(this.log, 'start') + this.sum(this.log, 'new') - this.sum(this.log, 'died')
  }

  missing(): number {
    const i = this.log.findLastIndex((e) => e.k === 'count')
    if (i < 0) return 0
    const after = this.log.slice(i + 1)
    if (after.some((e) => e.k === 'found')) return 0
    return Math.max(0, this.total() - (this.log[i]!.n + this.sum(after, 'new') - this.sum(after, 'died')))
  }

  add(k: string, n: number): void {
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 10)
    this.log.push({ id, at: Date.now(), k, n })
  }

  edit(id: string, n: number): void {
    this.log.find((e) => e.id === id)!.n = n
  }

  del(id: string): void {
    this.log = this.log.filter((e) => e.id !== id)
  }

  eggs(day: string): number {
    return this.laid[day] ?? 0
  }

  setEggs(day: string, n: number): void {
    this.laid[day] = Math.max(0, n)
  }

  dump(): string {
    return JSON.stringify({ v: 1, log: this.log, eggs: this.laid })
  }
}
