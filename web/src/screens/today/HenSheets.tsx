import { useState } from 'react'
import { useActions } from '@/data'
import type { Today } from '@/data/types'
import { Choice } from '@/ui/Choice'
import { NumberField } from '@/ui/NumberField'
import { countOf } from '@/ui/words'
import { SaveSheet } from '../SaveSheet'
import styles from './HenSheets.module.css'

interface Props {
  today: Today
  onClose(): void
}

export function EggsSheet({ today, onClose }: Props) {
  const { setEggs } = useActions()
  const [eggs, setEggsTo] = useState(today.eggs)
  return (
    <SaveSheet title="Eggs today" action="Save" save={() => setEggs(today.day, eggs)} onClose={onClose}>
      <NumberField label="Eggs today" thing="egg" value={eggs} onChange={setEggsTo} />
    </SaveSheet>
  )
}

export function TotalSheet({ today, onClose }: Props) {
  const { correctTotal } = useActions()
  const [hens, setHens] = useState(today.total)
  return (
    <SaveSheet title="How many hens live here?" action="Save" save={() => correctTotal(hens)} onClose={onClose}>
      <NumberField label="Hens that live here" thing="hen" value={hens} onChange={setHens} />
    </SaveSheet>
  )
}

export function NewHensSheet({ onClose }: Props) {
  const { addHens } = useActions()
  const [hens, setHens] = useState(1)
  return (
    <SaveSheet title="New hens" action={`Add ${countOf(hens, 'hen')}`} save={() => addHens(hens)} onClose={onClose}>
      <NumberField label="How many new hens?" thing="hen" value={hens} min={1} onChange={setHens} />
    </SaveSheet>
  )
}

/** When hens are missing, a dead hen may be one of them. Then it is not missing any more. */
export function DiedSheet({ today: { total, missing }, onClose }: Props) {
  const { hensDied } = useActions()
  const [hens, setHens] = useState(1)
  const [answer, setAnswer] = useState<number | null>(null)
  const most = Math.min(hens, missing)
  const among = Math.min(answer ?? most, most)
  const notSeen = `${countOf(missing, 'hen')} not seen`
  return (
    <SaveSheet
      title={hens === 1 ? 'A hen died' : `${countOf(hens, 'hen')} died`}
      action="Save"
      disabled={most === 1 && answer === null}
      save={() => hensDied(hens, among)}
      onClose={onClose}
    >
      <NumberField
        label="How many died?"
        thing="hen"
        value={hens}
        min={1}
        max={Math.max(1, total)}
        onChange={setHens}
      />
      {most === 1 && (
        <Choice
          legend={hens === 1 ? `Was it one of the ${notSeen}?` : `Was the ${notSeen} one of them?`}
          value={answer === null ? null : answer > 0 ? 'yes' : 'no'}
          options={[
            { value: 'yes', label: 'Yes' },
            { value: 'no', label: 'No' },
          ]}
          onChange={(value) => setAnswer(value === 'yes' ? 1 : 0)}
        />
      )}
      {most > 1 && (
        <div className={styles.among}>
          <p>How many of them were among the {notSeen}?</p>
          <NumberField
            label={`How many were among the ${notSeen}?`}
            thing="hen not seen"
            size="middle"
            value={among}
            max={most}
            onChange={setAnswer}
          />
        </div>
      )}
    </SaveSheet>
  )
}
