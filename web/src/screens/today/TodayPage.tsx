import { useState } from 'react'
import { useSheds, useToday } from '@/data'
import type { Today } from '@/data/types'
import { useWide } from '@/ui/useWide'
import { Waiting } from '@/ui/Waiting'
import { DiedSheet, EggsSheet, NewHensSheet, TotalSheet } from './HenSheets'
import { LaptopToday } from './LaptopToday'
import { PhoneToday } from './PhoneToday'

export type Task = 'eggs' | 'total' | 'new' | 'died'

/** What both layouts of the page show. */
export interface TodayProps {
  today: Today
  shedName: string
  canEdit: boolean
  /** Opens a small form. */
  ask(task: Task): void
}

const sheets = { eggs: EggsSheet, total: TotalSheet, new: NewHensSheet, died: DiedSheet }

export function TodayPage() {
  const today = useToday()
  const { current, canEdit } = useSheds()
  const wide = useWide()
  const [task, setTask] = useState<Task | null>(null)
  if (!today || !current) return <Waiting title="Today" />

  const Layout = wide ? LaptopToday : PhoneToday
  const TaskSheet = task && sheets[task]
  return (
    <>
      <Layout today={today} shedName={current.name} canEdit={canEdit} ask={setTask} />
      {TaskSheet && <TaskSheet today={today} onClose={() => setTask(null)} />}
    </>
  )
}
