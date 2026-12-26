import { vi } from 'vitest'
import type { Detection } from '../decode.ts'
import type { Detector } from '../detector.ts'
import type { Box } from '../geometry.ts'
import { groupSweep, type SmallCopy } from '../track/index.ts'
import { drawnHens, film, paintShed, toRgba } from './drawn-shed.ts'

/**
 * jsdom has no canvas and no camera. Here a canvas only remembers which part of the drawn shed it shows,
 * and paints that part when its points are read. A canvas that was given back cannot be used any more, as in Safari.
 */

export interface Scene {
  /** What is seen, in points of the drawing. */
  view: Box
  /** The picture was turned after it was taken. */
  turned: boolean
}

type Drawable = CanvasImageSource & Partial<{ width: number; height: number; videoWidth: number; videoHeight: number }>

const scenes = new WeakMap<object, Scene | (() => Scene)>()
let canvases: HTMLCanvasElement[] = []

export const hens = drawnHens()
let painted: SmallCopy | null = null
const shed = () => (painted ??= paintShed(hens))
/** Changes every point that is read, to make a recording dark. */
let light = (value: number) => value

export function changeLight(change: (value: number) => number): void {
  light = change
}

export function showScene(on: object, scene: Scene | (() => Scene)): void {
  scenes.set(on, scene)
}

export function sceneOf(source: object): Scene {
  const scene = scenes.get(source)
  if (!scene) throw new Error('Nothing was drawn here')
  return typeof scene === 'function' ? scene() : scene
}

/** Canvases that still take memory and are larger than the small copies. */
export function bigCanvases(): HTMLCanvasElement[] {
  return canvases.filter((c) => c.width * c.height > 480 * 480)
}

function sizeOf(source: Drawable): { w: number; h: number } {
  const w = source.videoWidth || source.width || 0
  const h = source.videoHeight || source.height || 0
  if (!w || !h) throw new DOMException('The picture is empty', 'InvalidStateError')
  return { w: Number(w), h: Number(h) }
}

function pretendContext(canvas: HTMLCanvasElement) {
  let turned = false
  return {
    canvas,
    fillRect() {},
    save() {},
    restore() {},
    beginPath() {},
    ellipse() {},
    clip() {},
    translate() {},
    rotate: () => (turned = true),
    drawImage(source: Drawable, ...at: number[]) {
      const { w, h } = sizeOf(source)
      const { view, turned: before } = sceneOf(source)
      const [sx, sy, sw, sh] = at.length === 8 ? (at as [number, number, number, number]) : [0, 0, w, h]
      const part = {
        x: view.x + ((sx + sw / 2) / w - 0.5) * view.w,
        y: view.y + ((sy + sh / 2) / h - 0.5) * view.h,
        w: (view.w * sw) / w,
        h: (view.h * sh) / h,
      }
      showScene(canvas, { view: part, turned: before || turned })
    },
    getImageData: (_x: number, _y: number, w: number, h: number) => ({
      data: toRgba(film(shed(), sceneOf(canvas).view, w, h), light),
    }),
  }
}

/** Puts the pretend canvas in place. `onVideo` can change video elements too. vitest's restoreMocks undoes it. */
export function usePretendCanvas(onVideo: (video: HTMLVideoElement) => void = () => {}): void {
  canvases = []
  light = (value) => value
  const contexts = new WeakMap<HTMLCanvasElement, ReturnType<typeof pretendContext>>()
  const create = document.createElement.bind(document)
  vi.spyOn(document, 'createElement').mockImplementation((name: string) => {
    const element = create(name)
    if (element instanceof HTMLCanvasElement) canvases.push(element)
    if (element instanceof HTMLVideoElement) onVideo(element)
    return element
  })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
    if (!contexts.has(this)) contexts.set(this, pretendContext(this))
    return contexts.get(this) as never
  })
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (this: HTMLCanvasElement, done) {
    const jpeg = new Blob(['picture'], { type: 'image/jpeg' })
    showScene(jpeg, sceneOf(this))
    sizes.set(jpeg, { width: this.width, height: this.height })
    setTimeout(() => done(jpeg), 5)
  })
  vi.stubGlobal('createImageBitmap', async (from: HTMLCanvasElement | Blob) => {
    const { width, height } = from instanceof Blob ? sizes.get(from)! : from
    if (!width || !height) throw new DOMException('The picture is empty', 'InvalidStateError')
    const bitmap = { width, height, close: vi.fn() }
    showScene(bitmap, sceneOf(from))
    return bitmap
  })
}
const sizes = new WeakMap<Blob, { width: number; height: number }>()

/** What a perfect model would find in a picture of the drawn shed. */
export function perfectLook(picture: HTMLCanvasElement): Detection[] {
  const { view, turned } = sceneOf(picture)
  if (turned) return []
  return hens.flatMap((hen) => {
    const x = (hen.x - view.x) / view.w + 0.5
    const y = (hen.y - view.y) / view.h + 0.5
    if (x < 0.03 || x > 0.97 || y < 0.03 || y > 0.97) return []
    return { kind: 'hen' as const, p: 0.85, sure: true, x, y, w: hen.w / view.w, h: hen.h / view.h }
  })
}

/** A detector without a worker. The grouping is the real one. */
export function pretendDetector(look = perfectLook) {
  return {
    prepare: vi.fn<Detector['prepare']>(async (onLoading) => onLoading?.(1, 1)),
    find: vi.fn<Detector['find']>(async (picture) => look(picture)),
    group: vi.fn<Detector['group']>(async (frames) => groupSweep(frames)),
  }
}

/** A phone that films the drawn shed: `at` says where it looks, 0 (left end) to 1 (right end). */
export function pretendCamera(at: () => number) {
  const size = { w: 640, h: 480 }
  const state = { ...size, stopped: 0, opened: 0, active: true, released: false }
  const video = document.createElement('video')
  const view = () => ({ x: 380 + at() * 1040, y: 300, w: 760, h: 570 })
  showScene(video, () => ({ view: view(), turned: false }))
  Object.defineProperties(video, {
    videoWidth: { get: () => (video.srcObject ? state.w : 0) },
    videoHeight: { get: () => (video.srcObject ? state.h : 0) },
    srcObject: { value: null, writable: true },
    play: { value: async () => {} },
  })
  const track = { stop: () => (state.stopped++, (state.active = false)), getSettings: () => ({ deviceId: 'back' }) }
  const getUserMedia = vi.fn(async (_asked?: MediaStreamConstraints) => {
    state.opened++
    state.active = true
    return {
      get active() {
        return state.active
      },
      getTracks: () => [track],
      getVideoTracks: () => [track],
    } as unknown as MediaStream
  })
  const enumerateDevices = vi.fn(async (): Promise<Partial<MediaDeviceInfo>[]> => [])
  vi.stubGlobal('navigator', {
    userAgent: 'iPhone',
    mediaDevices: { getUserMedia, enumerateDevices },
    wakeLock: { request: async () => ({ release: async () => void (state.released = true) }) },
  })
  return { video, state, getUserMedia, enumerateDevices }
}
