import { useEffect, useRef, type CSSProperties } from 'react'
import styles from './PlaceMenu.module.css'

interface Props {
  /** The question, for screen readers. */
  label: string
  /** The place in the box around it. */
  x: number
  y: number
  /** Opens upwards when the place is low. */
  upwards: boolean
  options: { words: string; choose(): void }[]
  onClose(): void
}

/** A few answers right at the place that was tapped. */
export function PlaceMenu({ label, x, y, upwards, options, onClose }: Props) {
  const menu = useRef<HTMLDivElement>(null)

  useEffect(() => {
    menu.current?.querySelector('button')?.focus({ preventScroll: true })
    // A tap on the picture is left to the picture: it closes the menu and does nothing else.
    const outside = ({ target }: PointerEvent) => {
      if (target instanceof Element && !menu.current?.contains(target) && !target.closest('[data-picture]')) onClose()
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [onClose])

  return (
    <div
      ref={menu}
      role="group"
      aria-label={label}
      className={styles.menu}
      data-upwards={upwards}
      style={{ '--x': `${x}px`, '--y': `${y}px` } as CSSProperties}
    >
      {options.map(({ words, choose }) => (
        <button key={words} type="button" onClick={choose}>
          {words}
        </button>
      ))}
    </div>
  )
}
