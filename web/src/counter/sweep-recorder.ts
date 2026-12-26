import { LIVE_RATE, LONGEST_RECORDING, MOST_CHECKED, MOST_KEPT, PHOTO_SIZE } from './config.ts'
import { Follower } from './follower.ts'
import { usualLength } from './habits.ts'
import { KeptPictures } from './kept-pictures.ts'
import { Pick } from './pick.ts'
import { copyOf } from './picture.ts'
import { QualityWatch } from './quality.ts'
import type { Shot, Source } from './source.ts'
import type { PathPoint } from './sweep/path.ts'
import type { RecordingState } from './types.ts'

/** Moving faster than this (pictures a second) leaves hens out. */
const TOO_FAST = 0.5
/** The warning stays for this many pictures, so that it can be read. */
const WARN_FOR = 5

/** Tells if the phone moves too fast. */
export class SpeedWatch {
  private last: (PathPoint & { t: number }) | null = null
  private warn = 0

  add(shot: PathPoint & { t: number }): boolean {
    const { last } = this
    this.last = shot
    const speed = last ? Math.hypot(shot.x - last.x, shot.y - last.y) / Math.max(0.05, shot.t - last.t) : 0
    this.warn = !shot.ok || speed > TOO_FAST ? WARN_FOR : Math.max(0, this.warn - 1)
    return this.warn > 0
  }
}

/** How far the phone went from one end to the other, sideways or up and down, in pictures. */
export class LengthMeter {
  private low = { x: 0, y: 0 }
  private high = { x: 0, y: 0 }

  add({ x, y }: { x: number; y: number }): number {
    this.low = { x: Math.min(this.low.x, x), y: Math.min(this.low.y, y) }
    this.high = { x: Math.max(this.high.x, x), y: Math.max(this.high.y, y) }
    return this.length
  }

  get length(): number {
    return Math.max(this.high.x - this.low.x, this.high.y - this.low.y)
  }
}

/** One sweep, from the first picture to the last. */
export class SweepRecorder {
  private readonly follower = new Follower()
  private readonly pick = new Pick<Shot>()
  private readonly pictures = new KeptPictures()
  private readonly speed = new SpeedWatch()
  private readonly quality = new QualityWatch(LIVE_RATE)
  private readonly meter = new LengthMeter()
  private readonly started = performance.now()
  private readonly usual: number
  private readonly width: number
  private readonly height: number

  constructor(
    private readonly video: HTMLVideoElement,
    wide: boolean,
  ) {
    this.usual = usualLength(wide)
    this.width = video.videoWidth
    this.height = video.videoHeight
  }

  /** The phone was turned: the pictures before and after do not fit together. */
  get turned(): boolean {
    return this.video.videoWidth !== this.width || this.video.videoHeight !== this.height
  }

  /** No more pictures can be kept. */
  get full(): boolean {
    return this.pick.kept.length >= MOST_KEPT || (performance.now() - this.started) / 1000 > LONGEST_RECORDING
  }

  get length(): number {
    return this.meter.length
  }

  /** Takes the picture that the camera shows now. */
  take(): RecordingState {
    const { video, width, height, pick, pictures } = this
    const seconds = (performance.now() - this.started) / 1000
    const shot = this.follower.add(video, width, height, seconds)
    const finished = pick.kept.length
    // Only the sharpest picture of each small piece of the way is kept.
    const dropped = pick.add(shot)
    if (dropped !== shot) pictures.hold(shot, copyOf(video, width, height, PHOTO_SIZE))
    if (dropped) pictures.drop(dropped)
    for (const done of pick.kept.slice(finished)) pictures.pack(done)

    const tooFast = this.speed.add(shot)
    const quality = this.quality.add(shot)
    const along = Math.min(1, this.meter.add(shot) / this.usual)
    return { hint: tooFast ? 'fast' : quality, seconds, along }
  }

  finish(): Source {
    const { pictures, follower } = this
    const shots = this.pick.end(MOST_CHECKED)
    pictures.keepOnly(shots)
    return {
      kind: 'sweep',
      shots,
      pictures: shots.length,
      lost: follower.lost,
      open: (shot) => pictures.open(shot),
      close: () => pictures.close(),
    }
  }

  close(): void {
    this.pictures.close()
  }
}
