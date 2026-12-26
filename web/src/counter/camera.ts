import { CounterError } from './types.ts'
import { checkStopped, orStopped, until } from './wait.ts'

export interface Camera {
  /** The camera has a wide lens that can be switched. */
  canGoWide: boolean
  wide: boolean
  /** The phone took the camera away, for example for a call. */
  readonly lost: boolean
  close(): void
}

/** The 4:3 picture is the whole sensor. The usual 16:9 one is cut from it and shows less of the shed. */
const SIZE = { width: { ideal: 1920 }, height: { ideal: 1440 } }

const stop = (stream: MediaStream) => stream.getTracks().forEach((track) => track.stop())

async function ask(video: MediaTrackConstraints, signal: AbortSignal): Promise<MediaStream> {
  const asked = navigator.mediaDevices.getUserMedia({ audio: false, video: { ...video, ...SIZE } })
  try {
    return await orStopped(asked, signal)
  } catch (problem) {
    // The person can stop while the phone still asks for permission: the camera must not stay on after that.
    asked.then(stop, () => {})
    throw problem
  }
}

/** Android phones zoom out below 1x with the same camera. `zoom` is not in the types of the browser yet. */
type ZoomAbilities = MediaTrackCapabilities & { zoom?: { min: number } }
type ZoomSetting = MediaTrackConstraintSet & { zoom: number }

interface Opened {
  stream: MediaStream
  canGoWide: boolean
  wide: boolean
}

/** Phones with an extra wide lens (0.5x) either zoom out below 1x, or list it as a camera of its own. */
async function openWidest(wide: boolean, signal: AbortSignal): Promise<Opened> {
  const zoom = /Android/.test(navigator.userAgent) ? { zoom: true } : {}
  const back: MediaTrackConstraints = { facingMode: { ideal: 'environment' }, ...zoom }
  const stream = await ask(back, signal)
  try {
    const track = stream.getVideoTracks()[0]!
    const range = (track.getCapabilities?.() as ZoomAbilities | undefined)?.zoom
    if (range && range.min < 0.95) {
      const advanced: ZoomSetting[] = [{ zoom: wide ? range.min : 1 }]
      await track.applyConstraints({ advanced })
      return { stream, canGoWide: true, wide }
    }
    const devices = await navigator.mediaDevices.enumerateDevices()
    const lens = devices.find((d) => d.kind === 'videoinput' && /ultra.?wide/i.test(d.label) && !/front/i.test(d.label))
    if (!lens) return { stream, canGoWide: false, wide: false }
    if (!wide || track.getSettings().deviceId === lens.deviceId) return { stream, canGoWide: true, wide }
    stop(stream)
    try {
      return { stream: await ask({ deviceId: { exact: lens.deviceId } }, signal), canGoWide: true, wide: true }
    } catch {
      return { stream: await ask(back, signal), canGoWide: true, wide: false }
    }
  } catch (problem) {
    if (signal.aborted || !stream.active) {
      stop(stream)
      throw problem
    }
    // The choice of lens is an extra. The camera itself works.
    return { stream, canGoWide: false, wide: false }
  }
}

function problemOf(problem: unknown): CounterError {
  if (problem instanceof CounterError) return problem
  const name = problem instanceof Error || problem instanceof DOMException ? problem.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError')
    return new CounterError('camera-blocked', { cause: problem })
  if (name === 'NotFoundError' || name === 'OverconstrainedError')
    return new CounterError('no-camera', { cause: problem })
  // Usually another app has it.
  return new CounterError('camera-did-not-start', { cause: problem })
}

/** Opens the camera at the back of the phone and shows it in `video`. */
export async function openCamera(video: HTMLVideoElement, wantWide: boolean, signal: AbortSignal): Promise<Camera> {
  checkStopped(signal)
  if (!navigator.mediaDevices?.getUserMedia) throw new CounterError('no-camera')
  let opened: Opened | undefined
  const close = () => {
    if (opened) stop(opened.stream)
    video.srcObject = null
  }
  try {
    opened = await openWidest(wantWide, signal)
    const { stream, canGoWide, wide } = opened
    video.muted = true
    video.playsInline = true
    video.srcObject = stream
    video.play().catch(() => {
      // Some browsers refuse although the picture comes. If it does not come, the next line notices.
    })
    if (!(await until(() => video.videoWidth > 0, 5000, signal))) throw new CounterError('camera-did-not-start')
    return {
      canGoWide,
      wide,
      get lost() {
        return !stream.active
      },
      close,
    }
  } catch (problem) {
    close()
    checkStopped(signal)
    throw problemOf(problem)
  }
}
