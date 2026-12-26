import { Heading } from './Heading'
import styles from './Waiting.module.css'

/** A page whose records are still being read, or are on their way to this phone for the first time. */
export function Waiting({ title }: { title: string }) {
  return (
    <main aria-busy="true">
      <Heading title={title} className="spoken">
        {title}
      </Heading>
      <p className={styles.wait}>Getting the records. The first time on a phone this needs the internet.</p>
    </main>
  )
}
