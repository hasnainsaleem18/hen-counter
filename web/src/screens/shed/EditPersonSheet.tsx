import { useState } from 'react'
import { usePeople } from '@/data'
import type { Person, Shed } from '@/data/types'
import { Button } from '@/ui/Button'
import { Choice } from '@/ui/Choice'
import { SaveSheet } from '../SaveSheet'
import { roleOptions } from './roles'

interface Props {
  person: Person
  shed: Shed
  onClose(): void
}

export function EditPersonSheet({ person, shed, onClose }: Props) {
  const { setRole, remove } = usePeople()
  const [role, choose] = useState<'editor' | 'viewer'>(person.role === 'viewer' ? 'viewer' : 'editor')
  const [sure, setSure] = useState(false)

  if (sure) {
    return (
      <SaveSheet
        title={`Remove ${person.name}?`}
        action="Remove"
        save={() => remove(person.id)}
        onClose={onClose}
        more={
          <Button look="words" onClick={() => setSure(false)}>
            Go back
          </Button>
        }
      >
        <p>
          {person.name} will not see {shed.name} any more. What they saved stays.
        </p>
      </SaveSheet>
    )
  }
  return (
    <SaveSheet
      title={person.name}
      action="Save"
      save={() => setRole(person.id, role)}
      onClose={onClose}
      more={<Button onClick={() => setSure(true)}>Remove from this shed</Button>}
    >
      <Choice legend={`What may ${person.name} do?`} quietLegend value={role} options={roleOptions} onChange={choose} />
    </SaveSheet>
  )
}
