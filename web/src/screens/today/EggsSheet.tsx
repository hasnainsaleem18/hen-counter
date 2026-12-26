import { useState } from 'react'
import { useActions } from '@/data'
import type { Today } from '@/data/types'
import { NumberField } from '@/ui/NumberField'
import { SaveSheet } from '../SaveSheet'

export function EggsSheet({ today, onClose }: { today: Today; onClose(): void }) {
  const { setEggs } = useActions()
  const [eggs, setEggsTo] = useState(today.eggs)
  return (
    <SaveSheet title="Eggs today" action="Save" save={() => setEggs(today.day, eggs)} onClose={onClose}>
      <NumberField label="Eggs today" thing="egg" value={eggs} onChange={setEggsTo} />
    </SaveSheet>
  )
}
