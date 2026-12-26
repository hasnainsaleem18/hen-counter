import { useSession, useSync } from '@/data'
import type { SyncApi } from '@/data/types'
import type { IconName } from '@/ui/Icon'
import { ago, countOf } from '@/ui/words'

export interface SyncWords {
  icon: IconName
  /** For a small label. */
  short: string
  /** The person has to sign in before anything can be sent. */
  signIn: boolean
}

const small = (state: SyncApi['state'], waiting: number): Omit<SyncWords, 'signIn'> => {
  switch (state) {
    case 'local':
      return { icon: 'phone', short: 'On this phone only' }
    case 'saved':
      return { icon: 'check', short: 'Saved' }
    case 'saving':
      return { icon: 'cloud', short: 'Saving' }
    case 'offline':
      return { icon: 'offline', short: waiting > 0 ? `No internet, ${waiting} waiting` : 'No internet' }
    case 'problem':
      return { icon: 'offline', short: waiting > 0 ? `${waiting} not sent yet` : 'Not sent yet' }
    case 'gone':
      return { icon: 'warning', short: 'Not in your account' }
  }
}

/** Where the records are now, in a few words. */
export function useSyncWords(): SyncWords {
  const { status } = useSession()
  const { state, waiting } = useSync()
  if (status === 'expired') return { icon: 'person', short: 'Sign in again', signIn: true }
  return { ...small(state, waiting), signIn: false }
}

/** The same in a full sentence. safe: what happens to the changes that wait. */
export function syncSentence({ state, waiting, lastSaved }: SyncApi, now: number): string {
  const safe =
    waiting > 0
      ? `${countOf(waiting, 'change')} ${waiting === 1 ? 'is' : 'are'} safe on this phone and will be sent later.`
      : 'You can go on. Everything is kept on this phone.'
  switch (state) {
    case 'local':
      return 'Your records are only on this phone.'
    case 'saved':
      return lastSaved === null ? 'All saved.' : `All saved, ${ago(lastSaved, now)}.`
    case 'saving':
      return 'Saving.'
    case 'offline':
      return `No internet. ${safe}`
    case 'problem':
      return `Not everything could be sent. ${safe}`
    case 'gone':
      return 'This shed is not in your account any more. To keep its records, download a backup on the Shed page first.'
  }
}
