import type { CounterProblem } from '@/counter/types'

interface Words {
  title: string
  more: string
  /** What helps most: the same again, or a file. */
  best: 'again' | 'file'
}

/** Where a blocked camera can be allowed again depends on the phone. */
const allowCamera = (browser: string) =>
  /iPhone|iPad/.test(browser)
    ? 'Allow the camera when your phone asks. If it does not ask, look for Safari in Settings, then Camera, and choose Allow.'
    : 'Allow the camera when the browser asks. If it does not ask, tap the sign in front of the address of this page and allow the camera there.'

/** What went wrong and what to do now. browser: what the browser calls itself. */
export function problemWords(problem: CounterProblem, browser: string): Words {
  switch (problem) {
    case 'camera-blocked':
      return { title: 'The camera is blocked', more: allowCamera(browser), best: 'again' }
    case 'no-camera':
      return { title: 'No camera found', more: 'Choose a video or a photo of the shed instead.', best: 'file' }
    case 'camera-did-not-start':
      return {
        title: 'The camera stopped',
        more: 'Close other apps that use the camera and keep this page open while you record.',
        best: 'again',
      }
    case 'cannot-open-photo':
      return {
        title: 'This photo did not open',
        more: 'Choose another photo, or take a new picture here.',
        best: 'file',
      }
    case 'cannot-open-video':
      return {
        title: 'This video did not open',
        more: 'Choose another video, or record a new one here.',
        best: 'file',
      }
    case 'model-did-not-load':
      return {
        title: 'The counter is not on this phone yet',
        more: 'It needs the internet once. Connect, then try again. What you recorded is still here.',
        best: 'again',
      }
    case 'counting-failed':
      return {
        title: 'The count did not finish',
        more: 'Try again. If it stops again, close other apps or use a shorter video.',
        best: 'again',
      }
  }
}
