import { useState } from 'react'
import { useSheds, useToday } from '@/data'
import type { Today } from '@/data/types'
import { useWide } from '@/ui/useWide'
import { Waiting } from '@/ui/Waiting'
import { EggsSheet } from './EggsSheet'
import { LaptopToday } from './LaptopToday'
import { PhoneToday } from './PhoneToday'

/** What both layouts of the page show. */
export interface TodayProps {
  today: Today
  shedName: string
  /** Opens the place to type the eggs. */
  onType(): void
}

export function TodayPage() {
  const today = useToday()
  const { current } = useSheds()
  const wide = useWide()
  const [typing, setTyping] = useState(false)
  if (!today || !current) return <Waiting title="Today" />

  const Layout = wide ? LaptopToday : PhoneToday
  return (
    <>
      <Layout today={today} shedName={current.name} onType={() => setTyping(true)} />
      {typing && <EggsSheet today={today} onClose={() => setTyping(false)} />}
    </>
  )
}
