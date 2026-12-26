import { useState } from 'react'
import { useActions } from '@/data'
import type { HenRecord, RecordKind } from '@/data/types'
import { Button } from '@/ui/Button'
import { Choice } from '@/ui/Choice'
import { NumberField } from '@/ui/NumberField'
import { clock } from '@/ui/words'
import { SaveSheet } from '../SaveSheet'
import { countWords } from './countWords'

interface Props {
  onClose(): void
}

export function DayEggsSheet({ day, eggs, onClose }: Props & { day: string; eggs: number }) {
  const { setEggs } = useActions()
  const [n, setN] = useState(eggs)
  return (
    <SaveSheet title="Eggs" action="Save" save={() => setEggs(day, n)} onClose={onClose}>
      <NumberField label="Eggs on this day" thing="egg" value={n} onChange={setN} />
    </SaveSheet>
  )
}

/** Changes a count, or deletes it. That cannot be taken back, so it is asked once more. */
export function CountSheet({ count, onDeleted, onClose }: Props & { count: HenRecord; onDeleted(): void }) {
  const { edit, remove } = useActions()
  const [n, setN] = useState(count.n)
  const [deleting, setDeleting] = useState(false)

  if (deleting) {
    const deleteIt = async () => {
      const answer = await remove(count.id)
      if (answer.ok) onDeleted()
      return answer
    }
    return (
      <SaveSheet
        title="Delete this count?"
        action="Yes, delete it"
        save={deleteIt}
        onClose={onClose}
        more={<Button onClick={() => setDeleting(false)}>No, keep it</Button>}
      >
        <p>
          {countWords(count)}, at {clock(count.at)}. You cannot get it back.
        </p>
      </SaveSheet>
    )
  }
  return (
    <SaveSheet
      title="Hens counted"
      action="Save"
      save={() => edit(count.id, n)}
      onClose={onClose}
      more={<Button onClick={() => setDeleting(true)}>Delete it</Button>}
    >
      <NumberField label="Hens counted" thing="hen" value={n} onChange={setN} />
    </SaveSheet>
  )
}

const kinds: { value: RecordKind; label: string }[] = [
  { value: 'eggs', label: 'Eggs' },
  { value: 'count', label: 'A count of the hens' },
]

export function AddSheet({ day, onClose }: Props & { day: string }) {
  const { addFor } = useActions()
  const [kind, setKind] = useState<RecordKind>('eggs')
  const [n, setN] = useState(1)
  const thing = kind === 'eggs' ? 'egg' : 'hen'
  return (
    <SaveSheet title="Add for this day" action="Add" save={() => addFor(day, kind, n)} onClose={onClose}>
      <Choice legend="What do you want to add?" quietLegend value={kind} options={kinds} onChange={setKind} />
      <NumberField label={`How many ${thing}s?`} thing={thing} value={n} min={1} onChange={setN} />
    </SaveSheet>
  )
}
