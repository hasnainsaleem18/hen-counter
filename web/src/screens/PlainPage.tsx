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
  /** For a page that fills itself later: a screen reader hears the new heading. */
  live?: boolean
  children: ReactNode
}

/** A page without the menu: signing in, setting up a shed, joining one. */
export function PlainPage({ title, sign, intro, hen, live, children }: Props) {
  return (
    <main className={styles.page}>
      <header className={classes('planks', styles.head, hen && styles.withHen)}>
        {hen && <Hen className={styles.hen} />}
        <Heading title={title} live={live} className={styles.title}>
          {sign ?? title}
        </Heading>
        {intro && <p className={styles.intro}>{intro}</p>}
      </header>
      <div className={styles.body}>{children}</div>
    </main>
  )
}
