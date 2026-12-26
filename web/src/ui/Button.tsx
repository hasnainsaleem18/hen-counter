import type { ChangeEvent, ComponentProps, ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router'
import { classes } from './classes'
import { Icon, type IconName } from './Icon'
import styles from './Button.module.css'

type Look = 'main' | 'quiet' | 'glass' | 'ink' | 'paper' | 'plain' | 'words'

interface Dress {
  look?: Look
  icon?: IconName
  small?: boolean
}

const dress = ({ look = 'quiet', small }: Dress, className?: string) =>
  classes(styles.button, styles[look], small && styles.small, className)

function Inside({ look, icon, children }: Dress & { children: ReactNode }) {
  return (
    <>
      {icon && <Icon name={icon} size={look === 'main' ? 28 : 22} weight={look === 'main' ? 2.4 : 2} />}
      <span>{children}</span>
    </>
  )
}

export function Button({ look, icon, small, className, children, ...rest }: Dress & ComponentProps<'button'>) {
  return (
    <button type="button" className={dress({ look, small }, className)} {...rest}>
      <Inside look={look} icon={icon}>
        {children}
      </Inside>
    </button>
  )
}

export function ButtonLink({ look, icon, small, className, children, ...rest }: Dress & LinkProps) {
  return (
    <Link className={dress({ look, small }, className)} {...rest}>
      <Inside look={look} icon={icon}>
        {children}
      </Inside>
    </Link>
  )
}

interface FileButtonProps extends Dress {
  accept: string
  className?: string
  children: ReactNode
  onFile(file: File): void
}

/** Opens the chooser of the phone. The same file can be chosen twice in a row. */
export function FileButton({ look, icon, small, className, accept, children, onFile }: FileButtonProps) {
  const chosen = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) onFile(file)
  }
  return (
    <label className={classes(dress({ look, small }, className), styles.file)}>
      <input type="file" className="spoken" accept={accept} onChange={chosen} />
      <Inside look={look} icon={icon}>
        {children}
      </Inside>
    </label>
  )
}

type RoundLook = 'quiet' | 'glass' | 'shade' | 'straw'

interface RoundDress {
  icon: IconName
  /** What it does, for screen readers. */
  label: string
  look?: RoundLook
}

export function RoundButton({
  icon,
  label,
  look = 'quiet',
  className,
  ...rest
}: RoundDress & ComponentProps<'button'>) {
  return (
    <button type="button" aria-label={label} className={classes(styles.round, styles[look], className)} {...rest}>
      <Icon name={icon} weight={2.4} />
    </button>
  )
}

export function RoundLink({ icon, label, look = 'quiet', className, ...rest }: RoundDress & LinkProps) {
  return (
    <Link aria-label={label} className={classes(styles.round, styles[look], className)} {...rest}>
      <Icon name={icon} weight={2.4} />
    </Link>
  )
}
