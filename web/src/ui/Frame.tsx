import type { ReactNode } from 'react'
import { NavLink } from 'react-router'
import { classes } from './classes'
import { Icon, type IconName } from './Icon'
import { UpdateBar } from './UpdateBar'
import { useWide } from './useWide'
import styles from './Frame.module.css'

const places: { to: string; name: string; icon: IconName }[] = [
  { to: '/', name: 'Count', icon: 'count' },
  { to: '/today', name: 'Today', icon: 'egg' },
  { to: '/history', name: 'History', icon: 'calendar' },
  { to: '/shed', name: 'Shed', icon: 'shed' },
]

interface Props {
  /** In the middle of something: no tabs on a phone, and no news about a new version. */
  busy?: boolean
  children: ReactNode
}

/** A page with the menu: tabs at the bottom of a phone, a painted board at the side of a laptop. */
export function Frame({ busy = false, children }: Props) {
  const wide = useWide()
  return (
    <div className={styles.frame}>
      <a href="#page" className={styles.skip}>
        Skip the menu
      </a>
      <nav aria-label="Main" className={classes(styles.menu, wide && 'planks', busy && styles.sideOnly)}>
        <div aria-hidden="true" className={`sign ${styles.name}`}>
          Hen
          <br />
          counter
        </div>
        <ul>
          {places.map(({ to, name, icon }) => (
            <li key={to}>
              <NavLink to={to} end={to === '/'} className={styles.link}>
                <span>
                  <Icon name={icon} weight={2.2} />
                </span>
                {name}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <div id="page" className={styles.page}>
        {!busy && <UpdateBar />}
        {children}
      </div>
    </div>
  )
}
