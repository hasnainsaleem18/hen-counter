import { useState } from 'react'
import { Link } from 'react-router'
import { useSession, useSheds } from '@/data'
import { Button } from '@/ui/Button'
import { Heading } from '@/ui/Heading'
import { Icon } from '@/ui/Icon'
import { Waiting } from '@/ui/Waiting'
import { Account, MakeAccount } from './Account'
import { ChangeSheet } from './ChangeSheet'
import { Records } from './Records'
import styles from './ShedPage.module.css'

export function ShedPage() {
  const { current } = useSheds()
  const { status } = useSession()
  const [changing, setChanging] = useState(false)
  if (!current) return <Waiting title="Shed" />

  return (
    <main className={styles.shed}>
      <header className={`planks ${styles.head}`}>
        <Heading title="Shed" className={styles.name}>
          {current.name}
        </Heading>
        <Button look="glass" small icon="down" onClick={() => setChanging(true)}>
          Change
        </Button>
      </header>
      <div className={styles.body}>
        {status === 'guest' ? <MakeAccount /> : <Account />}
        <Records key={current.id} shed={current} />
        <Link to="/new-shed" className={styles.another}>
          Add another shed
          <Icon name="right" />
        </Link>
      </div>
      {changing && <ChangeSheet onClose={() => setChanging(false)} />}
    </main>
  )
}
