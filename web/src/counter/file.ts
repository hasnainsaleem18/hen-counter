import { openPhoto } from './photo.ts'
import type { Source } from './source.ts'
import type { Progress } from './types.ts'
import { openVideo } from './video.ts'

/** Some phones do not say what kind of file it is. Then the name has to do. */
function isPhoto(file: File): boolean {
  return file.type ? file.type.startsWith('image/') : /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)
}

/** Opens a saved photo or video. */
export async function openFile(
  file: File,
  { signal, onProgress }: { signal: AbortSignal; onProgress: (p: Progress) => void },
): Promise<Source> {
  const url = URL.createObjectURL(file)
  const onPart = (part: number) => onProgress({ step: 'reading', part })
  onPart(0)
  try {
    const source = await (isPhoto(file) ? openPhoto(url, signal) : openVideo(url, signal, onPart))
    return {
      ...source,
      close() {
        source.close()
        URL.revokeObjectURL(url)
      },
    }
  } catch (problem) {
    URL.revokeObjectURL(url)
    throw problem
  }
}
