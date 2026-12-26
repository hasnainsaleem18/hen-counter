import { MOVED, PHOTO_SIZE } from './config.ts'
import { countSweep } from './count-sweep.ts'
import type { Detection } from './decode.ts'
import { Desk, type Counted, type Point } from './desk.ts'
import type { Detector } from './detector.ts'
import { swapAxes } from './geometry.ts'
import { cutOut, type Turn } from './picture.ts'
import { Pace } from './progress.ts'
import { judge } from './quality.ts'
import type { Source } from './source.ts'
import { combine } from './still.ts'
import { alignViews, joinViews } from './sweep/join.ts'
import { oneWay } from './sweep/views.ts'
import type { CountResult, Dot, Progress } from './types.ts'
import { chooseSamples, findTurn, turnPoint } from './upright.ts'
import { drawWide, layOut } from './wide.ts'

const asDot = ({ kind, x, y, w, h, sure }: Detection): Omit<Dot, 'id'> => ({ kind, x, y, w, h, sure })

/** Looks at a few pictures one after the other, at full size. */
async function lookAtAll(desk: Desk, points: Point[], turn: Turn) {
  const pace = new Pace(points.map(() => 1))
  const pictures: HTMLCanvasElement[] = []
  const found: Detection[][] = []
  for (const { index } of points) {
    const picture = await desk.open(index, turn)
    desk.reporter.counting(pace, picture)
    found.push(await desk.look(picture, { size: PHOTO_SIZE }))
    pictures.push(picture)
    pace.next()
  }
  return { pictures, found }
}

/** The phone was held still: the sharpest picture of the beginning, the middle and the end. */
async function countStill(desk: Desk, points: Point[], turn: Turn, tooFast: boolean): Promise<Counted> {
  const n = points.length
  const chosen =
    n < 3
      ? points
      : [0, 1, 2].map((i) =>
          points
            .slice(Math.floor((i * n) / 3), Math.floor(((i + 1) * n) / 3))
            .reduce((a, b) => (b.sharp > a.sharp ? b : a)),
        )
  const { pictures, found } = await lookAtAll(desk, chosen, turn)
  const { best, dots } = combine(found)
  return { picture: pictures[best]!, dots: dots.map(asDot), repeats: [], pictures: chosen.length, tooFast }
}

/** One photo, or a panorama that was cut into pieces. */
async function countPhoto(desk: Desk, points: Point[], turn: Turn, tall: boolean): Promise<Counted> {
  const { pictures, found } = await lookAtAll(desk, points, turn)
  const first = pictures[0]!
  if (pictures.length === 1) {
    return { picture: first, dots: found[0]!.map(asDot), repeats: [], pictures: 1, tooFast: false }
  }
  const alongSweep = tall ? found.map((list) => list.map(swapAxes)) : found
  const aligned = alignViews(points, alongSweep)
  const joined = joinViews(aligned, alongSweep)
  const layout = layOut(aligned, first.width, first.height, tall)
  const own = joined
    .filter((d) => d.outside)
    .map((d) => {
      const picture = pictures[d.view]!
      const { x, y } = aligned.places[d.view]!
      const inView = { ...d, x: d.x - x, y: d.y - y }
      return { box: d, source: picture, from: cutOut(tall ? swapAxes(inView) : inView, picture) }
    })
  return {
    picture: drawWide(layout, pictures, own),
    dots: joined.map((d) => ({ ...asDot(d), ...layout.parts(d) })),
    repeats: [],
    pictures: pictures.length,
    tooFast: false,
  }
}

function spread(values: number[]): number {
  return Math.max(...values) - Math.min(...values)
}

/** Counts the hens and eggs in pictures that were just taken or opened. */
export async function countSource(
  source: Source,
  detector: Detector,
  o: { signal: AbortSignal; onProgress: (p: Progress) => void },
): Promise<CountResult> {
  const started = performance.now()
  const desk = new Desk(source, detector, o.signal, o.onProgress)
  const { shots, kind } = source
  let result: Counted | undefined
  try {
    const points = shots.map(({ x, y, ok, sharp }, index): Point => ({ x, y, ok, sharp, index }))
    const samples = []
    for (const { index } of chooseSamples(points)) samples.push(await desk.open(index, 0))
    desk.reporter.counting(new Pace(points.map(() => 1)), samples[0]!)
    const turn = await findTurn(samples, (picture, size) => desk.look(picture, { size, quick: true }))
    for (const sample of samples) desk.close(sample)

    const upright = points.map((p) => turnPoint(p, turn))
    const followed = upright.filter((p) => p.ok)
    const upDown = spread(followed.map((p) => p.y))
    const tall = kind !== 'still' && upDown > MOVED && upDown > spread(followed.map((p) => p.x))
    const path = tall ? upright.map((p) => ({ ...p, x: p.y, y: p.x })) : upright

    if (kind === 'photo') result = await countPhoto(desk, path, turn, tall)
    else if (kind === 'sweep' && spread(oneWay(path).map((p) => p.x)) >= MOVED) {
      result = await countSweep(desk, source, upright, path, turn, tall)
    } else {
      // A sweep that was so fast that nobody could follow it looks like a phone that was held still.
      result = await countStill(desk, path, turn, source.lost > 0)
    }

    const { dots, ...rest } = result
    return {
      ...rest,
      dots: dots.map((dot, i) => ({ id: i + 1, ...dot })),
      quality: judge(shots),
      ms: performance.now() - started,
    }
  } finally {
    desk.closeAll(result?.picture)
  }
}
