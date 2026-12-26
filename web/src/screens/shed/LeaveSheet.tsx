import { usePeople } from '@/data'
import type { Person, Shed } from '@/data/types'
import { SaveSheet } from '../SaveSheet'

export function LeaveSheet({ you, shed, onClose }: { you: Person; shed: Shed; onClose(): void }) {
  const { remove } = usePeople()
  return (
    <SaveSheet title={`Leave ${shed.name}?`} action="Leave" save={() => remove(you.id)} onClose={onClose}>
      <p>You will not see this shed any more. What you saved stays in it. To come back you need a new link.</p>
    </SaveSheet>
  )
}
