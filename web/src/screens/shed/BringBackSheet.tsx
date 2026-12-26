import { bringBack } from '@/data'
import type { Backup, Shed } from '@/data/types'
import { countOf } from '@/ui/words'
import { SaveSheet } from '../SaveSheet'

interface Props {
  shed: Shed
  backup: Backup
  onDone(): void
  onClose(): void
}

export function BringBackSheet({ shed, backup, onDone, onClose }: Props) {
  const save = async () => {
    await bringBack(shed.id, backup)
    onDone()
  }
  return (
    <SaveSheet title="Bring back this backup?" action="Replace my records" save={save} onClose={onClose}>
      <p>
        The file has {countOf(backup.records.length, 'record')}
        {backup.name ? ` of ${backup.name}` : ''}. They take the place of everything that is in {shed.name} now
        {shed.people > 1 ? ', also for the other people' : ''}.
      </p>
    </SaveSheet>
  )
}
