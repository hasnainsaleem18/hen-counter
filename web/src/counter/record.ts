import { keepAwake } from './awake.ts'
import { openCamera, type Camera } from './camera.ts'
import { LIVE_RATE, MOVED } from './config.ts'
import { Follower } from './follower.ts'
import { likesWide, rememberLength, rememberWide } from './habits.ts'
import { KeptPictures } from './kept-pictures.ts'
import { copyOf } from './picture.ts'
import { QualityWatch } from './quality.ts'
import type { Source } from './source.ts'
import { SweepRecorder } from './sweep-recorder.ts'
import { CounterError, type Counter, type Recording, type RecordingState } from './types.ts'
import { follow, sleep } from './wait.ts'

type Options = Parameters<Counter['record']>[0]

const TICK = 1000 / LIVE_RATE
/** One picture is really a few, taken within a second: the hens move, so the count uses the best of them. */
const BURST = 6
const BURST_EVERY = 150
const BURST_SIZE = 1600

/** What the person asked for while the camera runs. */
interface Wishes {
  done: boolean
  lens: { wide: boolean; settled: (() => void)[] } | null
}

interface Running {
  camera: Camera
  video: HTMLVideoElement
  signal: AbortSignal
  wishes: Wishes
  onState: (s: RecordingState) => void
}

function checkCamera({ camera }: Running): void {
  if (camera.lost) throw new CounterError('camera-did-not-start')
}

/** Records one sweep. null: the lens was changed, so this one is worth nothing. */
async function recordSweep(o: Running): Promise<Source | null> {
  const { camera, video, signal, wishes, onState } = o
  let recorder = new SweepRecorder(video, camera.wide)
  try {
    do {
      const began = performance.now()
      checkCamera(o)
      if (recorder.turned) {
        recorder.close()
        recorder = new SweepRecorder(video, camera.wide)
      }
      onState(recorder.take())
      await sleep(Math.max(20, TICK - (performance.now() - began)), signal)
      if (wishes.lens) {
        recorder.close()
        return null
      }
    } while (!wishes.done && !recorder.full)
  } catch (problem) {
    recorder.close()
    throw problem
  }
  if (recorder.length >= MOVED) rememberLength(camera.wide, recorder.length)
  return recorder.finish()
}

/** Waits for the button, then takes a few pictures. null: the lens was changed. */
async function recordPicture({ camera, video, signal, wishes, onState }: Running): Promise<Source | null> {
  const began = performance.now()
  const quality = new QualityWatch(LIVE_RATE)
  const looks = new Follower()
  while (!wishes.done) {
    const seconds = (performance.now() - began) / 1000
    checkCamera({ camera, video, signal, wishes, onState })
    // The phone still moves to find the best place, so only the light is worth a warning now.
    const look = quality.add(looks.add(video, video.videoWidth, video.videoHeight, seconds))
    onState({ hint: look === 'dark' ? 'dark' : 'good', seconds, along: 0 })
    await sleep(TICK, signal)
    if (wishes.lens) return null
  }

  const follower = new Follower()
  const pictures = new KeptPictures()
  const shots = []
  try {
    for (let i = 0; i < BURST; i++) {
      const { videoWidth: w, videoHeight: h } = video
      const shot = follower.add(video, w, h, i)
      pictures.hold(shot, copyOf(video, w, h, BURST_SIZE))
      shots.push(shot)
      await sleep(BURST_EVERY, signal)
    }
  } catch (problem) {
    pictures.close()
    throw problem
  }
  return {
    kind: 'still',
    shots,
    pictures: shots.length,
    lost: 0,
    open: (shot) => pictures.open(shot),
    close: () => pictures.close(),
  }
}

export async function record({ mode, video, signal, onState }: Options): Promise<Recording> {
  const own = follow(signal)
  const onHidden = () => {
    // The phone stops the camera of a hidden page, so the rest of the sweep would be missing.
    if (document.hidden) own.stop(new DOMException('Stopped, because the page was hidden', 'AbortError'))
  }
  document.addEventListener('visibilitychange', onHidden)
  const letSleep = keepAwake()
  const wishes: Wishes = { done: false, lens: null }
  const settleLens = () => {
    const lens = wishes.lens
    wishes.lens = null
    lens?.settled.forEach((settle) => settle())
  }
  let over = false
  let camera: Camera | null = null
  const close = () => {
    over = true
    camera?.close()
    letSleep()
    own.done()
    document.removeEventListener('visibilitychange', onHidden)
    settleLens()
  }

  try {
    camera = await openCamera(video, likesWide(), own.signal)
  } catch (problem) {
    close()
    throw problem
  }

  const run = async (first: Camera): Promise<Source> => {
    const running: Running = { camera: first, video, signal: own.signal, wishes, onState }
    try {
      for (;;) {
        const source = await (mode === 'sweep' ? recordSweep(running) : recordPicture(running))
        if (source) return source
        running.camera.close()
        camera = running.camera = await openCamera(video, likesWide(), own.signal)
        recording.canGoWide = camera.canGoWide
        recording.wide = camera.wide
        settleLens()
      }
    } finally {
      close()
    }
  }

  const recording: Recording = {
    canGoWide: camera.canGoWide,
    wide: camera.wide,
    setWide(wide) {
      if (over || (!wishes.lens && wide === recording.wide)) return Promise.resolve()
      rememberWide(wide)
      return new Promise((resolve) => {
        wishes.lens = { wide, settled: [...(wishes.lens?.settled ?? []), resolve] }
      })
    },
    finish() {
      wishes.done = true
    },
    taken: run(camera),
  }
  // Whoever uses `taken` hears about a problem. Until then the browser must not call it unhandled.
  recording.taken.catch(() => {})
  return recording
}
