import type { ReactNode } from 'react'
import { classes } from '@/ui/classes'
import { Hen } from '@/ui/Hen'
import { Heading } from '@/ui/Heading'
import styles from './PlainPage.module.css'

interface Props {
  title: string
  /** The painted words, when they are not the title. */
  sign?: ReactNode
  intro?: ReactNode
  /** The white hen looks around the corner. */
  hen?: boolean
  children: ReactNode
}

/** A page without the menu: signing in, setting up a shed. */
export function PlainPage({ title, sign, intro, hen, children }: Props) {
  return (
    <main className={styles.page}>
      <header className={classes('planks', styles.head, hen && styles.withHen)}>
        {hen && <Hen className={styles.hen} />}
        <Heading title={title} className={styles.title}>
          {sign ?? title}
        </Heading>
        {intro && <p className={styles.intro}>{intro}</p>}
      </header>
      <div className={styles.body}>{children}</div>
    </main>
  )
}
