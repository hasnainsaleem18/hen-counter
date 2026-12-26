import { EGGS, EGGS_BELOW, HENS, SAME_BIRD, SAME_BIRD_INSIDE, type Wanted } from './config.ts'
import { iou, sharedArea, smallerArea, type Box } from './geometry.ts'
import type { Kind } from './types.ts'

/** One hen or egg in one picture. `p` is how clear it is, 0 to 1. */
export interface Detection extends Box {
  kind: Kind
  p: number
  sure: boolean
}

/** What the model says about one picture: for each of `places`, first the box (4 rows) and then a score for each class. */
export interface ModelOutput {
  data: Float32Array
  places: number
  /** Size of the picture that the model saw. */
  width: number
  height: number
}

/** Of two boxes on the same bird keep the clearer one. That includes a box that lies wholly inside the other. */
export function dropDoubles(list: Detection[]): Detection[] {
  const kept: Detection[] = []
  for (const a of [...list].sort((p, q) => q.p - p.p)) {
    const known = kept.some(
      (b) => iou(a, b) > SAME_BIRD || (a.kind === 'hen' && sharedArea(a, b) > SAME_BIRD_INSIDE * smallerArea(a, b)),
    )
    if (!known) kept.push(a)
  }
  return kept
}

function pickOut({ data, places, width, height }: ModelOutput, wanted: Wanted, lowest: number): Detection[] {
  const list: Detection[] = []
  const scores = (4 + wanted.modelClass) * places
  for (let i = 0; i < places; i++) {
    const p = data[scores + i]!
    if (p < lowest) continue
    const y = data[places + i]! / height
    if (wanted.kind === 'egg' && y < EGGS_BELOW) continue
    list.push({
      kind: wanted.kind,
      p,
      sure: p >= wanted.sure,
      x: data[i]! / width,
      y,
      w: data[2 * places + i]! / width,
      h: data[3 * places + i]! / height,
    })
  }
  return dropDoubles(list)
}

/** henMaybe: also take hens that are less clear than usual. */
export function readOutput(output: ModelOutput, henMaybe = HENS.maybe): Detection[] {
  return [...pickOut(output, HENS, henMaybe), ...pickOut(output, EGGS, EGGS.maybe)]
}
