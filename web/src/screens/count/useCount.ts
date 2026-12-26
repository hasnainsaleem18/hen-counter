import { useCallback, useEffect, useReducer, useRef } from 'react'
import { report } from '@/alerts'
import type { Progress } from '@/counter/types'
import { problemIn, theCounter } from './counter'
import { countReducer, idle, type CountState, type Job } from './machine'
import { useOrder, type Order } from './order'

const begin = (order: Order | null): CountState =>
  order === null
    ? idle
    : 'mode' in order
      ? { step: 'preparing', mode: order.mode }
      : { step: 'counting', job: order, progress: null }

/** Runs the counting. Leaving the page or starting something else stops what was running. */
export function useCount() {
  const { order, setOrder } = useOrder()
  const [state, dispatch] = useReducer(countReducer, order, begin)
  const running = useRef<AbortController | null>(null)

  const stop = useCallback(() => running.current?.abort(), [])

  const count = useCallback(
    async (job: Job) => {
      stop()
      const control = new AbortController()
      const { signal } = control
      running.current = control
      dispatch({ do: 'count', job })
      const options = {
        signal,
        onProgress: (progress: Progress) => {
          if (!signal.aborted) dispatch({ do: 'progress', progress })
        },
      }
      try {
        const counter = theCounter()
        const result =
          'file' in job ? await counter.countFile(job.file, options) : await counter.count(job.taken, options)
        if (!signal.aborted) dispatch({ do: 'counted', result })
      } catch (error) {
        if (signal.aborted) return
        report(error)
        dispatch({ do: 'failed', problem: problemIn(error, 'counting-failed'), again: job })
      }
    },
    [stop],
  )

  const close = useCallback(() => {
    stop()
    dispatch({ do: 'close' })
  }, [stop])

  useEffect(() => {
    if (order && 'file' in order) void count(order)
    if (order) setOrder(null)
  }, [order, setOrder, count])
  useEffect(() => stop, [stop])

  return { state, dispatch, count, close }
}
