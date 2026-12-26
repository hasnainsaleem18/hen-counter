import { useCallback, useState } from 'react'
import { report } from '@/alerts'
import type { Outcome } from '@/data/types'
import { errorWords } from './errorWords'

const isOutcome = (value: unknown): value is Outcome<unknown> =>
  typeof value === 'object' && value !== null && 'ok' in value

/** Runs one thing at a time that saves or sends, and keeps the words for when it does not work. */
export function useSaving() {
  const [busy, setBusy] = useState(false)
  const [wrong, setWrong] = useState<string | null>(null)
  const [fields, setFields] = useState<Record<string, string>>({})

  /** True when it worked. */
  const run = useCallback(async (work: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true)
    setWrong(null)
    setFields({})
    try {
      const value = await work()
      if (!isOutcome(value) || value.ok) return true
      setWrong(value.message)
      setFields(value.fields ?? {})
      return false
    } catch (error) {
      report(error)
      setWrong(errorWords(error) ?? 'This did not work. Try again.')
      return false
    } finally {
      setBusy(false)
    }
  }, [])

  return { busy, wrong, fields, run }
}
