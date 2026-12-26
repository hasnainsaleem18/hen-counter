import { groupEggs } from './eggs.ts'
import { groupMarks } from './groups.ts'
import { followSteps, type Frame, type Step } from './motion.ts'
import { cameBack, rejoin } from './rejoin.ts'

export type { SmallCopy } from './match.ts'
export type { Frame, Mark } from './motion.ts'

/** One hen or egg of a sweep, with every place where it was seen. */
export interface Group {
  sure: boolean
  marks: [frame: number, index: number][]
}

export interface SweepGroups {
  hens: Group[]
  eggs: Group[]
}

function groupHens(frames: Frame[], steps: Step[]): Group[] {
  const hens = rejoin(groupMarks(frames, steps), steps)
  // How long and how clearly a usual hen of this sweep is seen. A group far below that is no hen.
  const clear = hens.filter((h) => h.top >= 0.5 && h.best.size >= 3).map((h) => h.sum)
  const usual = clear.sort((a, b) => a - b)[clear.length >> 1] ?? 0
  return hens
    .filter((h) => h.best.size >= 3 && h.sum >= 0.12 * usual && h.top >= 0.4 && !cameBack(h, frames))
    .map((h) => ({
      sure: h.sum >= 0.35 * usual && h.top >= 0.6,
      marks: [...h.best.values()].map((v) => [v.frame, v.index]),
    }))
}

/**
 * Counts every hen and egg of a sweep once. All marks of all pictures are put into groups, one for each hen.
 * Marks of near pictures are compared by place (after following how the picture moved), size and colours.
 * Two marks in the same picture are two hens.
 */
export function groupSweep(frames: Frame[]): SweepGroups {
  const steps = followSteps(frames)
  return { hens: groupHens(frames, steps), eggs: groupEggs(frames, steps) }
}
