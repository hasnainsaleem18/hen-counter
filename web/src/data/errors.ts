import Dexie from 'dexie'
import { report } from '@/alerts'
import type { Outcome } from './types.ts'

/** An error whose message can be shown to the person as it is. */
export class Readable extends Error {
  constructor(
    message: string,
    readonly fields?: Record<string, string>,
    options?: ErrorOptions,
  ) {
    super(message, options)
    this.name = 'Readable'
  }
}

const refusedToSave = (e: unknown): boolean => e instanceof Dexie.DexieError || e instanceof DOMException

/** Storage errors get words for the person. Everything else, such as a mistake in the code, stays what it is. */
export const readable = (e: unknown): unknown =>
  refusedToSave(e)
    ? new Readable('The phone could not save this. Free some space, or leave private browsing.', undefined, {
        cause: e,
      })
    : e

export function outcome(work: () => Promise<void>): Promise<Outcome>
export function outcome<T>(work: () => Promise<T>): Promise<Outcome<T>>
export async function outcome<T>(work: () => Promise<T>): Promise<Outcome<T>> {
  try {
    return { ok: true, value: await work() }
  } catch (e) {
    const reason = readable(e)
    if (!(reason instanceof Readable)) throw e
    report(reason)
    return { ok: false, message: reason.message, ...(reason.fields && { fields: reason.fields }) }
  }
}

export async function orReadable<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work()
  } catch (e) {
    throw readable(e)
  }
}
