/** Finds hens and eggs in pictures, and groups them. Runs beside the page, so the page stays smooth. */
import { readOutput, type Detection } from './decode.ts'
import { Engine } from './engine.ts'
import { WITHOUT_GRAPHICS, type Answer, type LookFor, type Reply, type Request } from './messages.ts'
import { groupSweep } from './track/index.ts'

const page = self as unknown as DedicatedWorkerGlobalScope
const reply = (message: Reply) => page.postMessage(message)
const reasonOf = (problem: unknown) => (problem instanceof Error ? problem.message : String(problem))

/** The model needs sides that can be divided by 32. */
const side = (length: number) => Math.max(32, Math.round(length / 32) * 32)

async function find(engine: Engine, picture: ImageBitmap, look: LookFor): Promise<Detection[]> {
  const k = look.size / Math.max(picture.width, picture.height)
  const width = side(picture.width * k)
  const height = side(picture.height * k)
  const brush = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })
  if (!brush) throw new Error('No memory for another picture')
  brush.imageSmoothingQuality = 'high'
  brush.drawImage(picture, 0, 0, width, height)
  const rgba = brush.getImageData(0, 0, width, height).data

  const area = width * height
  const points = new Float32Array(3 * area)
  for (let i = 0, j = 0; i < area; i++, j += 4) {
    points[i] = rgba[j]! / 255
    points[area + i] = rgba[j + 1]! / 255
    points[2 * area + i] = rgba[j + 2]! / 255
  }
  return readOutput(await engine.run(points, width, height, !!look.quick), look.henMaybe)
}

async function answer(engine: Engine, request: Request): Promise<Answer> {
  if (request.kind === 'group') return groupSweep(request.frames)
  try {
    return await find(engine, request.picture, request.look)
  } finally {
    request.picture.close()
  }
}

const loading = Engine.load({
  graphics: page.name !== WITHOUT_GRAPHICS,
  onProgress: (done, total) => reply({ kind: 'loading', done, total }),
  onGraphics: (limit) => reply({ kind: 'graphics', limit }),
})
loading.then(
  () => reply({ kind: 'ready' }),
  (problem) => reply({ kind: 'no-model', reason: reasonOf(problem) }),
)

// One after the other: the engine can only do one picture at a time.
let last: Promise<unknown> = loading.catch(() => {})
page.onmessage = ({ data: request }: MessageEvent<Request>) => {
  last = last.then(async () => {
    try {
      reply({ kind: 'answer', id: request.id, answer: await answer(await loading, request) })
    } catch (problem) {
      reply({ kind: 'failed', id: request.id, reason: reasonOf(problem) })
    }
  })
}
