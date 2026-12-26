import { useState } from 'react'
import { useActions } from '@/data'
import type { HenRecord, RecordKind } from '@/data/types'
import { Button } from '@/ui/Button'
import { Choice } from '@/ui/Choice'
import { MOST, NumberField } from '@/ui/NumberField'
import { Wrong } from '@/ui/Wrong'
import { SaveSheet } from '../SaveSheet'
import { useSaving } from '../useSaving'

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

/** least: a record of nothing makes no sense for new, died and found. Those are deleted instead. */
const kinds: Record<RecordKind, { title: string; label: string; least: number }> = {
  start: { title: 'Hens added to the total', label: 'Hens added', least: 0 },
  new: { title: 'New hens', label: 'New hens', least: 1 },
  died: { title: 'Hens that died', label: 'Hens that died', least: 1 },
  found: { title: 'Hens found', label: 'Hens found', least: 1 },
  count: { title: 'Hens counted', label: 'Hens counted', least: 0 },
  eggs: { title: 'Eggs', label: 'Eggs', least: 0 },
}

export function EditSheet({ record, onClose }: Props & { record: HenRecord }) {
  const { edit, remove } = useActions()
  const [n, setN] = useState(record.n)
  const deleting = useSaving()
  const { title, label, least } = kinds[record.kind]
  return (
    <SaveSheet
      title={title}
      action="Save"
      disabled={deleting.busy}
      save={() => edit(record.id, n)}
      onClose={onClose}
      more={
        <>
          <Wrong>{deleting.wrong}</Wrong>
          <Button
            disabled={deleting.busy}
            onClick={() => void deleting.run(() => remove(record.id)).then((done) => done && onClose())}
          >
            Delete it
          </Button>
        </>
      }
    >
      <NumberField label={label} thing={record.kind === 'eggs' ? 'egg' : 'hen'} value={n} min={least} onChange={setN} />
    </SaveSheet>
  )
}

type Forgotten = 'eggs' | 'count' | 'new' | 'died'

const forgotten: { value: Forgotten; label: string }[] = [
  { value: 'eggs', label: 'Eggs' },
  { value: 'count', label: 'A count of the hens' },
  { value: 'new', label: 'New hens' },
  { value: 'died', label: 'Hens that died' },
]

export function AddSheet({ day, onClose }: Props & { day: string }) {
  const { addFor } = useActions()
  const [kind, setKind] = useState<Forgotten>('eggs')
  const [n, setN] = useState(1)
  const label = kind === 'eggs' ? 'How many eggs?' : 'How many hens?'
  return (
    <SaveSheet title="Add for this day" action="Add" save={() => addFor(day, kind, n)} onClose={onClose}>
      <Choice legend="What do you want to add?" quietLegend value={kind} options={forgotten} onChange={setKind} />
      <NumberField label={label} thing={kind === 'eggs' ? 'egg' : 'hen'} value={n} min={1} max={MOST} onChange={setN} />
    </SaveSheet>
  )
}
