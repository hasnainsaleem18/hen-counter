import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import type { Mode } from './machine'

/** Something to count, asked for on another page: "Count again" or a saved video. */
export type Order = { mode: Mode } | { file: File }

interface Orders {
  order: Order | null
  setOrder(order: Order | null): void
}

const Waiting = createContext<Orders>({ order: null, setOrder: () => {} })

export function OrderProvider({ children }: { children: ReactNode }) {
  const [order, setOrder] = useState<Order | null>(null)
  const value = useMemo(() => ({ order, setOrder }), [order])
  return <Waiting value={value}>{children}</Waiting>
}

export const useOrder = () => useContext(Waiting)

/** Goes to the count page and starts there at once. */
export function useCountNow() {
  const { setOrder } = useOrder()
  const navigate = useNavigate()
  return useCallback(
    (order: Order) => {
      setOrder(order)
      void navigate('/')
    },
    [setOrder, navigate],
  )
}
