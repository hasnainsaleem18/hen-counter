import { useState, type SubmitEvent } from 'react'
import { Link } from 'react-router'
import { bringBack, readBackup, useSession, useSheds } from '@/data'
import type { Backup } from '@/data/types'
import { Button, FileButton } from '@/ui/Button'
import { Field } from '@/ui/Field'
import { Waiting } from '@/ui/Waiting'
import { Wrong } from '@/ui/Wrong'
import { countOf } from '@/ui/words'
import { PlainPage } from '../PlainPage'
import { useGoWhen } from '../useGoWhen'
import { useSaving } from '../useSaving'
import styles from './NewShedPage.module.css'

/** The first page for a new person, and the way to a second shed. */
export function NewShedPage() {
  const { loading, sheds } = useSheds()
  // Asked once: the shed that is made here does not turn this into the page for a second one.
  const [first, setFirst] = useState<boolean | null>(null)
  if (first === null && !loading) setFirst(sheds.length === 0)
  return first === null ? <Waiting title="Your shed" /> : <NewShed first={first} />
}

function NewShed({ first }: { first: boolean }) {
  const { current, create } = useSheds()
  const { status } = useSession()
  const making = useSaving()
  const reading = useSaving()
  const [name, setName] = useState(first ? 'Home shed' : '')
  const [backup, setBackup] = useState<Backup | null>(null)
  const [tried, setTried] = useState(false)
  const [made, setMade] = useState<string | null>(null)
  useGoWhen(made !== null && current?.id === made, '/')
  const nameless = name.trim() === ''

  const open = (file: File) =>
    reading.run(async () => {
      const answer = await readBackup(file)
      if (answer.ok) {
        setBackup(answer.value)
        if (answer.value.name) setName(answer.value.name)
      }
      return answer
    })
  const start = async (event: SubmitEvent) => {
    event.preventDefault()
    setTried(true)
    if (nameless) return
    await making.run(async () => {
      const shed = await create(name.trim())
      if (backup) await bringBack(shed.id, backup)
      setMade(shed.id)
    })
  }

  return (
    <PlainPage
      title={first ? 'Your shed' : 'Another shed'}
      intro={backup ? 'Your old records are ready.' : 'Give it a name, then you can count.'}
      hen
    >
      <form className={styles.form} onSubmit={(event) => void start(event)}>
        <Field
          label="What do you call it?"
          value={name}
          maxLength={60}
          autoComplete="off"
          wrong={tried && nameless ? 'Give it a name.' : undefined}
          onChange={setName}
        />

        <div className={styles.end}>
          <Wrong>{making.wrong}</Wrong>
          <Button
            type="submit"
            look="main"
            className={styles.start}
            disabled={making.busy || reading.busy || made !== null}
          >
            Start
          </Button>
          {!first ? (
            <Link to="/shed">Go back</Link>
          ) : (
            status === 'guest' && <Link to="/sign-in">I have an account</Link>
          )}
        </div>

        <section className={styles.old}>
          {backup ? (
            <>
              <h2>{countOf(backup.records.length, 'old record')} found</h2>
              <Button look="plain" onClick={() => setBackup(null)}>
                Start without them
              </Button>
            </>
          ) : (
            <>
              <h2>Did you use the old hen counter?</h2>
              <p>Bring your old records with its backup file.</p>
              <Wrong>{reading.wrong}</Wrong>
              <FileButton look="plain" icon="upload" accept="application/json,.json" onFile={(file) => void open(file)}>
                Choose the backup file
              </FileButton>
            </>
          )}
        </section>
      </form>
    </PlainPage>
  )
}
