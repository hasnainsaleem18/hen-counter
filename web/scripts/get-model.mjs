// Gets the counting model for a build: node scripts/get-model.mjs
// The model is too large for git, so model.json says where it is and exactly which file it must be.
import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const web = join(dirname(fileURLToPath(import.meta.url)), '..')
const folder = join(web, 'public', 'model')

/** Says what is wrong with a file, or null when it is the right one. */
function wrongWith(data, { bytes, sha256 }) {
  if (data.length !== bytes) return `it has ${data.length} bytes instead of ${bytes}`
  const found = createHash('sha256').update(data).digest('hex')
  return found === sha256 ? null : `its sha256 is ${found} instead of ${sha256}`
}

async function readIfThere(path) {
  try {
    return await readFile(path)
  } catch (problem) {
    if (problem.code === 'ENOENT') return null
    throw problem
  }
}

/** Tries again when the other side is busy or the line breaks, so that one bad second does not stop a release. */
async function download(url) {
  for (let pause = 2; ; pause *= 2) {
    let problem
    try {
      const response = await fetch(url)
      if (response.ok) return Buffer.from(await response.arrayBuffer())
      problem = new Error(`${url} answered ${response.status}`)
      if (response.status < 500 && response.status !== 429) throw Object.assign(problem, { final: true })
    } catch (e) {
      problem = e
    }
    if (problem.final || pause > 16) throw problem
    console.log(`Model: ${problem.message}. Next try in ${pause} seconds`)
    await new Promise((done) => setTimeout(done, pause * 1000))
  }
}

async function get(file) {
  const path = join(folder, file.name)
  const there = await readIfThere(path)
  if (there && !wrongWith(there, file)) return `${file.name} is there already`

  const data = await download(file.url)
  const wrong = wrongWith(data, file)
  if (wrong) throw new Error(`${file.url} is not the right file: ${wrong}`)

  // Written next to it first, so that a build that is stopped halfway leaves no broken model.
  const part = `${path}.part`
  try {
    await writeFile(part, data)
    await rename(part, path)
  } finally {
    await rm(part, { force: true })
  }
  return `${file.name} downloaded, ${(file.bytes / 1e6).toFixed(1)} MB`
}

const { files } = JSON.parse(await readFile(join(web, 'model.json'), 'utf8'))
await mkdir(folder, { recursive: true })
try {
  for (const file of files) console.log(`Model: ${await get(file)}`)
} catch (problem) {
  console.error(`Model: ${problem.message}`, problem.cause?.message ?? '')
  process.exitCode = 1
}
