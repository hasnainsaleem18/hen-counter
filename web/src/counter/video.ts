import { LONGEST_VIDEO, MOST_CHECKED, PHOTO_SIZE, SHORT_VIDEO, SHORT_VIDEO_RATE, VIDEO_RATE } from './config.ts'
import { Follower } from './follower.ts'
import { Pick } from './pick.ts'
import { copyOf } from './picture.ts'
import type { Shot, Source } from './source.ts'
import { CounterError } from './types.ts'
import { checkStopped, sleep, until } from './wait.ts'

/** Stops after this many places in a row that could not be shown. */
const MOST_MISSES = 3

/** A saved video that can show the picture at any moment. */
class SavedVideo {
  private video: HTMLVideoElement | null = null
  private misses = 0

  constructor(
    private readonly url: string,
    private readonly signal: AbortSignal,
  ) {}

  get picture(): HTMLVideoElement {
    if (!this.video) throw new Error('The video is not open')
    return this.video
  }

  /** Seconds, or 0 when the browser cannot say: then only the first picture is used. */
  get duration(): number {
    const { duration } = this.picture
    return Number.isFinite(duration) ? Math.min(duration, LONGEST_VIDEO) : 0
  }

  /** iPhones only show pictures of a video that is on the page and has been started once. */
  async open(): Promise<void> {
    this.close()
    const video = document.createElement('video')
    this.video = video
    video.muted = true
    video.playsInline = true
    video.setAttribute('muted', '')
    video.setAttribute('playsinline', '')
    video.setAttribute('aria-hidden', 'true')
    video.preload = 'auto'
    video.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:.01;pointer-events:none'
    document.body.append(video)
    video.src = this.url
    video.load()
    if (!(await this.waitFor(() => video.readyState >= 1, 20_000))) throw new Error('The video did not open')
    if (video.readyState < 2 || !video.videoWidth) {
      await Promise.race([video.play().catch(() => {}), sleep(3000, this.signal)])
    }
    video.pause()
    const shows = await this.waitFor(() => video.readyState >= 2, 10_000)
    if (!shows || !video.videoWidth) throw new Error('The video has no picture')
  }

  /** Goes to a moment. false: it could not be shown, which can happen now and then. */
  async show(seconds: number): Promise<boolean> {
    let shown = await this.jump(seconds, 3000)
    if (!shown) {
      // Safari can get stuck after a few hundred jumps: open the video again and carry on from the same place.
      await this.open()
      shown = await this.jump(seconds, 5000)
    }
    this.misses = shown ? 0 : this.misses + 1
    if (this.misses > MOST_MISSES) throw new Error('The video got stuck')
    return shown
  }

  close(): void {
    const { video } = this
    if (!video) return
    video.removeAttribute('src')
    video.load()
    video.remove()
    this.video = null
  }

  private async jump(seconds: number, ms: number): Promise<boolean> {
    const video = this.picture
    let arrived = false
    const onSeeked = () => (arrived = true)
    video.addEventListener('seeked', onSeeked, { once: true })
    video.currentTime = seconds
    try {
      return await this.waitFor(() => arrived && !video.seeking && video.readyState >= 2, ms)
    } finally {
      video.removeEventListener('seeked', onSeeked)
    }
  }

  private async waitFor(ok: () => boolean, ms: number): Promise<boolean> {
    const { picture: video, signal } = this
    await until(() => video.error !== null || ok(), ms, signal)
    return !video.error && ok()
  }
}

/** The moments of a video that are looked at. */
export function momentsOf(duration: number): number[] {
  const rate = duration <= SHORT_VIDEO ? SHORT_VIDEO_RATE : VIDEO_RATE
  const n = Math.max(1, Math.floor(duration * rate))
  return Array.from({ length: n }, (_, i) => ((i + 0.5) * duration) / n)
}

/** Reads a video once from the beginning to the end, and remembers which moments to count. */
export async function openVideo(url: string, signal: AbortSignal, onPart: (part: number) => void): Promise<Source> {
  const video = new SavedVideo(url, signal)
  try {
    await video.open()
    const { videoWidth: w, videoHeight: h } = video.picture
    const { duration } = video
    const moments = momentsOf(duration)
    const follower = new Follower()
    const pick = new Pick<Shot>()
    for (const [i, t] of moments.entries()) {
      onPart(i / moments.length)
      if (!duration || (await video.show(t))) pick.add(follower.add(video.picture, w, h, t))
    }
    const shots = pick.end(MOST_CHECKED)
    if (!shots.length) throw new Error('The video showed no picture')
    return {
      kind: 'sweep',
      shots,
      pictures: shots.length,
      lost: follower.lost,
      // The big pictures are not kept, because the video still has them.
      open: async (shot) => {
        if (duration) await video.show(shot.t)
        return copyOf(video.picture, w, h, PHOTO_SIZE)
      },
      close: () => video.close(),
    }
  } catch (problem) {
    video.close()
    checkStopped(signal)
    throw new CounterError('cannot-open-video', { cause: problem })
  }
}
