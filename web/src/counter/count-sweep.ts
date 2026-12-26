import { HENS, PHOTO_SIZE, SWEEP_MAYBE, SWEEP_SIZE } from './config.ts'
import type { Detection } from './decode.ts'
import type { Counted, Desk, Point } from './desk.ts'
import { swapAxes } from './geometry.ts'
import { copyPart, cutOut, type Turn } from './picture.ts'
import { Pace } from './progress.ts'
import type { Source } from './source.ts'
import { alignViews, outsideStrip } from './sweep/join.ts'
import { chooseViews, oneWay } from './sweep/views.ts'
import type { SweepGroups } from './track/index.ts'
import type { Dot } from './types.ts'
import { turnCopy } from './upright.ts'
import { drawWide, layOut, type OwnPicture } from './wide.ts'

/** What was found in the pictures of a sweep. */
interface Looked {
  /** The pictures that are shown, with the eggs in them. */
  views: { index: number; picture: HTMLCanvasElement; eggs: Detection[] }[]
  /** The hens of every picture. */
  hens: Detection[][]
}

/** Looks for hens in every picture, and for eggs, at full size, in the few that are shown. */
async function lookAtSweep(desk: Desk, path: Point[], turn: Turn): Promise<Looked> {
  const shown = chooseViews(oneWay(path)).map((p) => p.index)
  const eggWork = (PHOTO_SIZE / SWEEP_SIZE) ** 2
  const pace = new Pace([...path.map(() => 1), ...shown.map(() => eggWork)])

  const pictures = new Map<number, HTMLCanvasElement>()
  const hens: Detection[][] = []
  for (const { index } of path) {
    const picture = await desk.open(index, turn)
    desk.reporter.counting(pace, picture)
    const found = await desk.look(picture, { size: SWEEP_SIZE, henMaybe: SWEEP_MAYBE, quick: true })
    hens.push(found.filter((d) => d.kind === 'hen'))
    if (shown.includes(index)) pictures.set(index, picture)
    else desk.close(picture)
    pace.next()
  }
  const views = []
  for (const index of shown) {
    const picture = pictures.get(index)!
    desk.reporter.counting(pace, picture)
    const found = await desk.look(picture, { size: PHOTO_SIZE })
    views.push({ index, picture, eggs: found.filter((d) => d.kind === 'egg') })
    pace.next()
  }
  return { views, hens }
}

interface Placed extends Detection {
  /** The view it is shown in or nearest to. x and y are places in the whole sweep. */
  view: number
  /** How far it lies outside the strip of that view. */
  outside: number
}

/** A sweep: hens are looked for in every kept picture, and each hen is counted once over all of them. */
export async function countSweep(
  desk: Desk,
  source: Source,
  /** Where the camera was, and the same with x along the way of the phone. */
  upright: Point[],
  path: Point[],
  turn: Turn,
  tall: boolean,
): Promise<Counted> {
  const { views, hens } = await lookAtSweep(desk, path, turn)
  desk.reporter.checking()
  const viewOf = new Map(views.map((v, i) => [v.index, i]))
  const groups: SweepGroups = await desk.detector.group(
    upright.map(({ x, y, index }) => {
      const view = viewOf.get(index)
      return {
        x,
        y,
        ...turnCopy(source.shots[index]!.copy, turn),
        hens: hens[index]!,
        eggs: view === undefined ? undefined : views[view]!.eggs,
      }
    }),
    desk.signal,
  )

  const alongSweep = (d: Detection) => (tall ? swapAxes(d) : d)
  const viewPoints = views.map((v) => path[v.index]!)
  const aligned = alignViews(
    viewPoints,
    views.map((v) => hens[v.index]!.filter((d) => d.p >= HENS.maybe).map(alongSweep)),
  )
  const { places, cuts } = aligned
  const { width, height } = views[0]!.picture
  const layout = layOut(aligned, width, height, tall)

  const dots: Omit<Dot, 'id'>[] = []
  const repeats: { x: number; y: number }[] = []
  const own: OwnPicture[] = []
  const add = (box: Placed, sure: boolean) => {
    const { kind } = box
    dots.push({ kind, sure, ...layout.parts(box) })
  }

  /** Groups that no shown picture has, under the picture that shows them best. */
  const elsewhere = new Map<number, { box: Placed; inPicture: Detection }[]>()
  for (const kind of ['hens', 'eggs'] as const) {
    for (const { sure, marks } of groups[kind]) {
      const seen = marks.map(([index, n]) => ({
        index,
        d: kind === 'eggs' ? views[viewOf.get(index)!]!.eggs[n]! : hens[index]![n]!,
      }))
      const inViews = seen
        .flatMap(({ index, d }) => {
          const view = viewOf.get(index)
          if (view === undefined) return []
          const along = alongSweep(d)
          const x = places[view]!.x + along.x
          return { ...along, x, y: places[view]!.y + along.y, view, outside: outsideStrip(cuts, view, x), inPicture: d }
        })
        .sort((a, b) => a.outside - b.outside || b.p - a.p)

      const [first, ...others] = inViews
      if (first) {
        add(first, sure)
        if (first.outside > 0) {
          const { picture } = views[first.view]!
          own.push({ box: first, source: picture, from: cutOut(first.inPicture, picture) })
        }
        for (const d of others) {
          if (d.outside >= d.w * 0.3) continue
          const { x, y } = layout.parts(d)
          repeats.push({ x, y })
        }
        continue
      }

      const { index, d } = seen.reduce((a, b) => (b.d.p > a.d.p ? b : a))
      const here = path[index]!
      const far = (view: number) => Math.abs(viewPoints[view]!.x - here.x)
      const view = viewPoints.map((_, i) => i).reduce((a, b) => (far(b) < far(a) ? b : a))
      const along = alongSweep(d)
      const box = {
        ...along,
        x: places[view]!.x + here.x - viewPoints[view]!.x + along.x,
        y: places[view]!.y + here.y - viewPoints[view]!.y + along.y,
        view,
        outside: 0,
      }
      add(box, sure)
      elsewhere.set(index, [...(elsewhere.get(index) ?? []), { box, inPicture: d }])
    }
  }

  for (const [index, list] of elsewhere) {
    const picture = await desk.open(index, turn)
    for (const { box, inPicture } of list) {
      const from = cutOut(inPicture, picture)
      const cut = copyPart(picture, from, PHOTO_SIZE)
      desk.keep(cut)
      own.push({ box, source: cut, from: { x: 0, y: 0, w: cut.width, h: cut.height } })
    }
    desk.close(picture)
  }
  return {
    picture: drawWide(
      layout,
      views.map((v) => v.picture),
      own,
    ),
    dots,
    repeats,
    pictures: path.length,
    tooFast: source.lost > 0,
  }
}
