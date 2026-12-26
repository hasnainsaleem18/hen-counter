import { findAgain } from './match.ts'
import type { Frame, Mark, Step } from './motion.ts'
import type { Group } from './index.ts'

interface SeenEgg extends Mark {
  frame: number
  index: number
}

/**
 * Eggs lie still, and there are only a few pictures with marked eggs. So each egg is followed, with the ground around it,
 * into the later pictures, and the same egg becomes one group.
 */
export function groupEggs(frames: Frame[], steps: Step[]): Group[] {
  const eggs: SeenEgg[] = frames.flatMap((f, frame) => (f.eggs ?? []).map((egg, index) => ({ ...egg, frame, index })))
  const parent = eggs.map((_, i) => i)
  const top = (i: number): number => (parent[i] === i ? i : (parent[i] = top(parent[i]!)))

  const pairs: [distance: number, a: number, b: number][] = []
  eggs.forEach((egg, a) => {
    let { x, y } = egg
    const ground = { w: Math.max(0.07, 3 * egg.w), h: Math.max(0.07, 3 * egg.h) }
    for (let i = egg.frame; i + 1 < frames.length; i++) {
      const f = frames[i]!
      const next = steps[i]!.follow(x, y, egg.h)
      const reach = Math.max(4, Math.round(0.04 * Math.max(f.w, f.h)))
      const found = findAgain(f, frames[i + 1]!, { ...ground, x, y }, next[0] * f.w, next[1] * f.h, reach, 0.1)
      ;[x, y] = found.alike > 0.5 ? [found.x, found.y] : next
      if (x < -0.05 || y < -0.05 || x > 1.05 || y > 1.05) break
      eggs.forEach((other, b) => {
        if (other.frame !== i + 1) return
        const far = Math.max(Math.abs(other.x - x) / (other.w + egg.w), Math.abs(other.y - y) / (other.h + egg.h)) * 2
        if (far < 1.2) pairs.push([far + 0.05 * (other.frame - egg.frame), a, b])
      })
    }
  })

  const members = (root: number) => eggs.filter((_, i) => top(i) === root)
  for (const [, a, b] of pairs.sort((p, q) => p[0] - q[0])) {
    const p = top(a)
    const q = top(b)
    if (p === q) continue
    // Two eggs in one picture are two eggs.
    const others = members(q)
    if (!members(p).some((u) => others.some((v) => u.frame === v.frame))) parent[p] = q
  }
  return eggs
    .map((_, i) => i)
    .filter((i) => top(i) === i)
    .map((root) => ({ sure: true, marks: members(root).map((e) => [e.frame, e.index]) }))
}
