import { useState } from 'react'
import { Link } from 'react-router'
import { makeBackup, readBackup, useSession, useSheds, useSync } from '@/data'
import type { Backup, Shed } from '@/data/types'
import { Button, FileButton } from '@/ui/Button'
import { Icon } from '@/ui/Icon'
import { useNow } from '@/ui/useNow'
import { Wrong } from '@/ui/Wrong'
import { ProblemNotice } from '../ProblemNotice'
import { syncSentence, useSyncWords } from '../syncWords'
import { useSaving } from '../useSaving'
import { BringBackSheet } from './BringBackSheet'
import { saveFile } from './saveFile'
import styles from './Records.module.css'

/** Where the records are, and a file with all of them. */
export function Records({ shed }: { shed: Shed }) {
  const { status } = useSession()
  const { canEdit } = useSheds()
  const sync = useSync()
  const { icon } = useSyncWords()
  const now = useNow()
  const { busy, wrong, run } = useSaving()
  const [backup, setBackup] = useState<Backup | null>(null)
  const [done, setDone] = useState(false)

  const download = () =>
    run(async () => {
      const { name, blob } = await makeBackup(shed.id)
      saveFile(name, blob)
    })
  const open = (file: File) =>
    run(async () => {
      setDone(false)
      const answer = await readBackup(file)
      if (answer.ok) setBackup(answer.value)
      return answer
    })

  return (
    <section>
      <h2>Your records</h2>
      {status === 'expired' ? (
        <p className={styles.state}>
          <Icon name="person" size={26} />
          <span>
            <Link to="/sign-in?next=/shed">Sign in again</Link>, so that your changes can be sent.
          </span>
        </p>
      ) : sync.state === 'problem' ? (
        <ProblemNotice boxed />
      ) : (
        <p className={styles.state} role="status">
          <Icon name={icon} size={26} weight={2.6} className={sync.state === 'saved' ? styles.good : undefined} />
          <span>{syncSentence(sync, now)}</span>
        </p>
      )}
      {done && <p className={styles.done}>Your records are back.</p>}
      <Wrong>{wrong}</Wrong>
      <div className={styles.buttons}>
        <Button icon="download" disabled={busy} onClick={() => void download()}>
          Download a backup
        </Button>
        {canEdit && (
          <FileButton icon="upload" accept="application/json,.json" onFile={(file) => void open(file)}>
            Bring back a backup
          </FileButton>
        )}
      </div>
      {backup && (
        <BringBackSheet shed={shed} backup={backup} onDone={() => setDone(true)} onClose={() => setBackup(null)} />
      )}
    </section>
  )
}
