import type { Detection } from './decode.ts'

/** The camera hardly moved when no picture shows fewer hens than this part of the best one. */
const STEADY = 0.6

interface SeenEgg {
  egg: Detection
  pictures: Set<number>
}

/**
 * Counts a few pictures of the same place. Hens move, so the count is one real picture and never a mix.
 * Steady camera: the picture at the upper quarter of the counts, because one lucky picture says little.
 * Moving camera (the counts differ a lot): the one that shows the most hens.
 * Eggs do not move, so an egg counts when at least a third of the pictures show it.
 */
export function combine(found: Detection[][]): { best: number; dots: Detection[] } {
  const hens = found.map((list) => list.filter((d) => d.kind === 'hen'))
  const order = hens.map((_, i) => i).sort((a, b) => hens[a]!.length - hens[b]!.length)
  const most = order.at(-1)!
  const moving = hens[order[0]!]!.length < hens[most]!.length * STEADY
  const best = moving ? most : order[Math.floor((order.length - 1) * 0.75)]!

  const eggs: SeenEgg[] = []
  found.forEach((list, picture) => {
    for (const d of list) {
      if (d.kind !== 'egg') continue
      const known = eggs.find(({ egg }) => Math.hypot(egg.x - d.x, egg.y - d.y) < Math.max(d.w, d.h) * 0.6)
      if (!known) {
        eggs.push({ egg: { ...d }, pictures: new Set([picture]) })
        continue
      }
      const { egg } = known
      const sure = egg.sure || d.sure
      const p = Math.max(egg.p, d.p)
      // The dot must lie on the egg in the picture that is shown.
      known.egg = { ...(picture === best ? d : egg), sure, p }
      known.pictures.add(picture)
    }
  })
  const counted = eggs.filter(({ pictures }) =>
    moving ? pictures.has(best) : pictures.size >= Math.ceil(found.length / 3),
  )
  return { best, dots: [...hens[best]!, ...counted.map(({ egg }) => egg)] }
}
