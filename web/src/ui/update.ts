import { createContext } from 'react'

/** A newer version of the app that waits to be used, or null. The app fills it in; the bar shows it. */
export const NewVersion = createContext<{ use(): void } | null>(null)
