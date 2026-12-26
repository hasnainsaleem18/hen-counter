import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { RoundButton } from './Button'
import styles from './Sheet.module.css'

interface Props {
  title: string
  children: ReactNode
  onClose(): void
}

/** A question or a small task on top of the page. It is open for as long as it is on the page. */
export function Sheet({ title, children, onClose }: Props) {
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)

  useLayoutEffect(() => {
    const box = dialog.current
    if (!box) return
    box.showModal()
    // Closing it hands the focus back to the button that opened it.
    return () => box.close()
  }, [])
  // Another title is another question in the same sheet. A screen reader starts there again.
  useLayoutEffect(() => heading.current?.focus(), [title])

  return (
    <dialog
      ref={dialog}
      className={styles.sheet}
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClose={(event) => {
        if (!event.currentTarget.open) onClose()
      }}
      onClick={(event) => {
        if (event.target === dialog.current) onClose()
      }}
    >
      <div className={styles.inside}>
        <div className={styles.head}>
          <h2 id={id} ref={heading} tabIndex={-1} className={`sign ${styles.title}`}>
            {title}
          </h2>
          <RoundButton icon="close" label="Close" onClick={onClose} />
        </div>
        {children}
      </div>
    </dialog>
  )
}
