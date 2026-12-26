/**
 * Big files are kept on the phone here and not by the service worker, because on the very first visit the service
 * worker is not in charge yet. Only one of them may do it, or each large file is written twice.
 */
const CACHE = 'hen-model'

async function openCache(): Promise<Cache | null> {
  try {
    return await caches.open(CACHE)
  } catch {
    // Private browsing. The file is then loaded again each time.
    return null
  }
}

type Bytes = Uint8Array<ArrayBuffer>

async function readAll(response: Response, bytes: number, onBytes: (n: number) => void): Promise<Bytes> {
  if (!response.body) throw new Error('Empty answer')
  const all = new Uint8Array(bytes)
  const reader = response.body.getReader()
  let at = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    if (at + value.length > bytes) {
      await reader.cancel()
      throw new Error('The file is larger than it should be')
    }
    all.set(value, at)
    at += value.length
    onBytes(value.length)
  }
  if (at !== bytes) throw new Error('The file is not complete')
  return all
}

/** Gives a file, from the phone if it is there. `bytes` is its exact size: anything else is not the file. */
export async function getFile(url: string, bytes: number, onBytes: (n: number) => void): Promise<Bytes> {
  const cache = await openCache()
  const kept = await cache?.match(url)
  if (kept) {
    const file = new Uint8Array(await kept.arrayBuffer())
    if (file.length === bytes) {
      onBytes(bytes)
      return file
    }
    await cache?.delete(url)
  }
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url}: ${response.status}`)
  const file = await readAll(response, bytes, onBytes)
  try {
    await cache?.put(url, new Response(file))
  } catch {
    // No room left. The file works for now and is loaded again next time.
  }
  return file
}

/** Is it on the phone, so that it can be had without internet? */
export async function isSaved(url: string): Promise<boolean> {
  return !!(await (await openCache())?.match(url))
}

/** Throws away files of older versions. */
export async function keepOnly(urls: string[]): Promise<void> {
  const cache = await openCache()
  if (!cache) return
  const wanted = new Set(urls.map((url) => new URL(url, location.origin).href))
  for (const request of await cache.keys()) if (!wanted.has(request.url)) await cache.delete(request)
}
