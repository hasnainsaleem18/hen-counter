import { useSyncExternalStore } from 'react'

/** A laptop: wide, and not a phone on its side. The style files use the same numbers. */
const query = '(min-width: 900px) and (min-height: 500px)'

function subscribe(changed: () => void) {
  const media = window.matchMedia(query)
  media.addEventListener('change', changed)
  return () => media.removeEventListener('change', changed)
}

/** True where there is room for the side menu and more than one column. */
export const useWide = () => useSyncExternalStore(subscribe, () => window.matchMedia(query).matches)
