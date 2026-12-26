import type { ReactNode } from 'react'
import { classes } from './classes'
import { Icon, type IconName } from './Icon'
import styles from './Notice.module.css'

interface Props {
  icon: IconName
  /** Inside a page instead of from edge to edge. */
  boxed?: boolean
  /** Something to do about it. */
  action?: ReactNode
  children: ReactNode
}

/** Something to know, said once in yellow. Screen readers say it when it appears. */
export function Notice({ icon, boxed, action, children }: Props) {
  return (
    <div role="status" className={classes(styles.notice, boxed && styles.boxed)}>
      <Icon name={icon} size={26} />
      <span>{children}</span>
      {action}
    </div>
  )
}
