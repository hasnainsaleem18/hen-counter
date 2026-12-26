import { useState } from 'react'
import { useSheds } from '@/data'
import { Choice } from '@/ui/Choice'
import { Field } from '@/ui/Field'
import { SaveSheet } from '../SaveSheet'

/** Another shed, or another name for this one. */
export function ChangeSheet({ onClose }: { onClose(): void }) {
  const { sheds, current, canEdit, choose, rename } = useSheds()
  const [id, setId] = useState(current?.id ?? '')
  const [name, setName] = useState(current?.name ?? '')
  if (!current) return null

  const same = id === current.id
  const save = async () => {
    if (!same) return choose(id)
    if (name.trim() !== current.name) return rename(current.id, name.trim())
  }
  return (
    <SaveSheet
      title={sheds.length > 1 ? 'Your sheds' : 'Your shed'}
      action={same ? 'Save' : `Open ${sheds.find((shed) => shed.id === id)?.name}`}
      disabled={same && !name.trim()}
      save={save}
      onClose={onClose}
    >
      {sheds.length > 1 && (
        <Choice
          legend="Which shed do you want to see?"
          value={id}
          options={sheds.map((shed) => ({ value: shed.id, label: shed.name }))}
          onChange={setId}
        />
      )}
      {same && canEdit && (
        <Field label="What do you call it?" value={name} maxLength={60} autoComplete="off" onChange={setName} />
      )}
    </SaveSheet>
  )
}
