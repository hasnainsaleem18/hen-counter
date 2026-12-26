import { files } from '../../model.json'
import type { Kind } from './types.ts'

/** Settings for counting. Chosen by testing on photos and videos of real sheds: do not change one without testing again. */

export interface ModelFile {
  url: string
  bytes: number
}

/**
 * The first file finds hens and eggs in photos and in the shown pictures of a sweep.
 * A second one, if there is one, is quicker and used for the many pictures of a sweep.
 */
export const MODELS: ModelFile[] = files.map(({ name, sha256, bytes }) => ({
  // The address changes with the file, so a phone never keeps an old model under the new one's name.
  url: `${import.meta.env.BASE_URL}model/${name}?v=${sha256.slice(0, 12)}`,
  bytes,
}))

/** Photos are checked at this many points on the long side ... */
export const PHOTO_SIZE = 1280
/** ... the pictures of a sweep at this many, because there are many of them and each hen is in several ... */
export const SWEEP_SIZE = 960
/** ... and at this many to find out which way is up. */
export const UPRIGHT_SIZE = 640

export interface Wanted {
  kind: Kind
  /** Number of this kind in the model's answer. */
  modelClass: number
  /** Lowest score to show it, and to be sure of it. */
  maybe: number
  sure: number
}

export const HENS: Wanted = { kind: 'hen', modelClass: 14, maybe: 0.15, sure: 0.35 }
export const EGGS: Wanted = { kind: 'egg', modelClass: 32, maybe: 0.25, sure: 0.4 }

/** Lowest score of a hen that is followed through a sweep: it is seen many times, so one faint look is fine. */
export const SWEEP_MAYBE = 0.08

/** Two boxes that cover each other more than this are the same bird ... */
export const SAME_BIRD = 0.5
/** ... and so are two hens when one box lies this much inside the other. */
export const SAME_BIRD_INSIDE = 0.95
/** Nothing in the top third of a picture is an egg. */
export const EGGS_BELOW = 0.33

/** Longest recording, in seconds. */
export const LONGEST_RECORDING = 40
/** Longest part of a saved video that is used, in seconds. */
export const LONGEST_VIDEO = 90
/** Pictures a second used to follow the phone while recording. */
export const LIVE_RATE = 8
/** The same in a saved video, and in a short one. */
export const VIDEO_RATE = 5
export const SHORT_VIDEO_RATE = 10
export const SHORT_VIDEO = 20

/** A sweep keeps one picture each time the phone moved this much (1 is a whole picture) ... */
export const KEEP_EVERY_MOVE = 0.06
/** ... or each time this many seconds passed. */
export const KEEP_EVERY_SECONDS = 0.4
/** Most pictures kept while recording, and most that are checked. */
export const MOST_KEPT = 160
export const MOST_CHECKED = 80

/** Less movement than this (in pictures) is a phone held still. */
export const MOVED = 0.2

/** Sizes of the two engines that can run the model, for the progress bar. They belong to onnxruntime-web 1.20.1. */
export const ENGINE_BYTES = { wasm: 11_246_032, webgpu: 21_663_894 }
