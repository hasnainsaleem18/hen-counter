import { useEffect, useEffectEvent, useState } from 'react'
import { usePeople } from '@/data'
import type { Shed } from '@/data/types'
import { Button, ButtonLink } from '@/ui/Button'
import { Choice } from '@/ui/Choice'
import { Sheet } from '@/ui/Sheet'
import { Wrong } from '@/ui/Wrong'
import { useSaving } from '../useSaving'
import styles from './AddPersonSheet.module.css'
import { roleOptions } from './roles'

type Role = 'editor' | 'viewer'

/**
 * A link that lets one person in. It is made as soon as the answer is known, because a phone only opens WhatsApp or
 * copies something in the very moment of the tap.
 */
export function AddPersonSheet({ shed, onClose }: { shed: Shed; onClose(): void }) {
  const { invite } = usePeople()
  const { busy, wrong, run } = useSaving()
  const [role, setRole] = useState<Role>('editor')
  const [links, setLinks] = useState<Partial<Record<Role, string>>>({})
  const [copied, setCopied] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const link = links[role]

  const make = useEffectEvent((wanted: Role) => {
    if (links[wanted]) return
    void run(async () => {
      const answer = await invite(wanted)
      if (answer.ok) setLinks((all) => ({ ...all, [wanted]: answer.value.url }))
      return answer
    })
  })
  useEffect(() => make(role), [role, attempt])

  const copy = async () => {
    if (link) setCopied(await run(() => navigator.clipboard.writeText(link)))
  }
  const message = `Join "${shed.name}" in the hen counter: ${link}`

  return (
    <Sheet title="Add a person" onClose={onClose}>
      <Choice
        legend="What may this person do?"
        quietLegend
        value={role}
        options={roleOptions}
        onChange={(next) => {
          setRole(next)
          setCopied(false)
        }}
      />
      <p className={styles.how}>Send them a link. It works for one person, for 7 days.</p>
      <Wrong>{wrong}</Wrong>
      {link ? (
        <>
          <ButtonLink
            look="main"
            icon="link"
            to={`https://wa.me/?text=${encodeURIComponent(message)}`}
            target="_blank"
            rel="noreferrer"
          >
            Send on WhatsApp
          </ButtonLink>
          <Button icon={copied ? 'check' : undefined} className={styles.copy} onClick={() => void copy()}>
            <span aria-live="polite">{copied ? 'Copied' : 'Copy the link'}</span>
          </Button>
        </>
      ) : (
        <Button look="main" disabled={busy} onClick={() => setAttempt(attempt + 1)}>
          {busy ? 'Making the link' : 'Try again'}
        </Button>
      )}
    </Sheet>
  )
}
