import styles from './Wrong.module.css'

/** Why something did not work. Screen readers say it at once. */
export const Wrong = ({ children }: { children: string | null }) =>
  children && (
    <p role="alert" className={styles.wrong}>
      {children}
    </p>
  )
