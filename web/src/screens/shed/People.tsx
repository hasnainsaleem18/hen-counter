import { useState } from 'react'
import { usePeople, useSheds } from '@/data'
import type { Person, Shed } from '@/data/types'
import { Button } from '@/ui/Button'
import { AddPersonSheet } from './AddPersonSheet'
import { EditPersonSheet } from './EditPersonSheet'
import { LeaveSheet } from './LeaveSheet'
import styles from './People.module.css'
import { roleWords } from './roles'
import { SignOutSheet } from './SignOutSheet'

type Asking = { what: 'add' | 'sign-out' | 'leave' } | { what: 'edit'; person: Person }

export function People({ shed }: { shed: Shed }) {
  const { loading, people } = usePeople()
  const { sheds } = useSheds()
  const [asking, setAsking] = useState<Asking | null>(null)
  const owner = shed.role === 'owner'
  const close = () => setAsking(null)
  const you = people?.find((person) => person.you)

  return (
    <section>
      <h2>People</h2>
      <ul className={styles.people}>
        <Row name="You" role={roleWords[shed.role]} tone="you">
          <Button small onClick={() => setAsking({ what: 'sign-out' })}>
            Sign out
          </Button>
        </Row>
        {people
          ?.filter((person) => !person.you)
          .map((person, i) => (
            <Row key={person.id} name={person.name} role={roleWords[person.role]} tone={i % 2 ? 'second' : 'first'}>
              {owner && (
                <Button small aria-label={`Edit ${person.name}`} onClick={() => setAsking({ what: 'edit', person })}>
                  Edit
                </Button>
              )}
            </Row>
          ))}
      </ul>
      {people === null && !loading && shed.shared && (
        <p className={styles.none}>The other people could not be loaded. They show here when there is internet.</p>
      )}
      {owner ? (
        <Button look="main" icon="plus" className={styles.add} onClick={() => setAsking({ what: 'add' })}>
          Add a person
        </Button>
      ) : (
        you && (
          <Button look="words" className={styles.leave} onClick={() => setAsking({ what: 'leave' })}>
            Leave this shed
          </Button>
        )
      )}

      {asking?.what === 'add' && <AddPersonSheet shed={shed} onClose={close} />}
      {asking?.what === 'edit' && <EditPersonSheet person={asking.person} shed={shed} onClose={close} />}
      {asking?.what === 'sign-out' && <SignOutSheet sheds={sheds.length} onClose={close} />}
      {asking?.what === 'leave' && you && <LeaveSheet you={you} shed={shed} onClose={close} />}
    </section>
  )
}

interface RowProps {
  name: string
  role: string
  tone: 'you' | 'first' | 'second'
  children: React.ReactNode
}

const Row = ({ name, role, tone, children }: RowProps) => (
  <li className={styles.row}>
    <span aria-hidden="true" className={`sign ${styles.letter}`} data-tone={tone}>
      {[...name][0]?.toUpperCase()}
    </span>
    <div className={styles.words}>
      <div className={styles.name}>{name}</div>
      <div className={styles.role}>{role}</div>
    </div>
    {children}
  </li>
)
