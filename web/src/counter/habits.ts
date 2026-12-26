/** Small things that the phone remembers between counts. Private browsing can refuse all of it, which is fine. */

const LENS = 'counter.lens'
const LENGTHS = 'counter.sweep-lengths'
/** Before the first sweep: a shed seen from one side, in picture widths. */
const FIRST_GUESS = 1.5
const REMEMBERED = 5

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Not remembered, then.
  }
}

/** The wide lens shows more hens at once, so it is used until the person changes it. */
export function likesWide(): boolean {
  return read(LENS) !== 'normal'
}

export function rememberWide(wide: boolean): void {
  write(LENS, wide ? 'wide' : 'normal')
}

/** The two lenses see a different part of the shed, so each has its own length. */
const lengthsKey = (wide: boolean) => `${LENGTHS}.${wide ? 'wide' : 'normal'}`

function lengths(wide: boolean): number[] {
  try {
    const list: unknown = JSON.parse(read(lengthsKey(wide)) ?? '[]')
    return Array.isArray(list) ? list.filter((n) => typeof n === 'number' && n > 0 && n < 100) : []
  } catch {
    return []
  }
}

/** How far the phone usually goes in one sweep, in picture widths. The middle one, so one odd sweep changes nothing. */
export function usualLength(wide: boolean): number {
  const sorted = lengths(wide).sort((a, b) => a - b)
  return sorted[sorted.length >> 1] ?? FIRST_GUESS
}

export function rememberLength(wide: boolean, length: number): void {
  write(lengthsKey(wide), JSON.stringify([...lengths(wide), length].slice(-REMEMBERED)))
}
