import { useState } from 'react'
import { Link } from 'react-router'
import { useSession, useSheds, useToday } from '@/data'
import { Button } from '@/ui/Button'
import { Heading } from '@/ui/Heading'
import { Icon } from '@/ui/Icon'
import { Waiting } from '@/ui/Waiting'
import { countOf } from '@/ui/words'
import { ChangeSheet } from './ChangeSheet'
import { MakeAccount } from './MakeAccount'
import { People } from './People'
import { Records } from './Records'
import styles from './ShedPage.module.css'

export function ShedPage() {
  const { current } = useSheds()
  const { status } = useSession()
  const today = useToday()
  const [changing, setChanging] = useState(false)
  if (!current) return <Waiting title="Shed" />

  const people = current.shared ? `, ${countOf(current.people, 'person', 'people')}` : ''
  return (
    <main className={styles.shed}>
      <header className={`planks ${styles.head}`}>
        <div>
          <Heading title="Shed" className={styles.name}>
            {current.name}
          </Heading>
          <p>
            {today && countOf(today.total, 'hen')}
            {people}
          </p>
        </div>
        <Button look="glass" small icon="down" onClick={() => setChanging(true)}>
          Change
        </Button>
      </header>
      <div className={styles.body}>
        {status === 'guest' ? <MakeAccount /> : <People key={current.id} shed={current} />}
        <Records key={`${current.id} records`} shed={current} />
        <Link to="/new-shed" className={styles.another}>
          Add another shed
          <Icon name="right" />
        </Link>
      </div>
      {changing && <ChangeSheet onClose={() => setChanging(false)} />}
    </main>
  )
}
