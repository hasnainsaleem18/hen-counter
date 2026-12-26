import { useEffect, useRef, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { classes } from './classes'

interface Props {
  /** The name of the page in the browser. */
  title: string
  /** For a page that changes without a new address, such as the steps of counting. */
  takeFocus?: boolean
  /** Read it out again when its words change. */
  live?: boolean
  className?: string
  children: ReactNode
}

/** The heading of a page. It takes the focus when the page opens, so that a screen reader starts there. */
export function Heading({ title, takeFocus = false, live = false, className, children }: Props) {
  const heading = useRef<HTMLHeadingElement>(null)
  const firstPage = useLocation().key === 'default'
  const focusOnOpen = useRef(takeFocus || !firstPage)

  useEffect(() => {
    document.title = `${title} | Hen counter`
  }, [title])
  useEffect(() => {
    if (focusOnOpen.current) heading.current?.focus({ preventScroll: true })
  }, [])

  return (
    <h1
      ref={heading}
      tabIndex={-1}
      className={classes('sign', className)}
      aria-live={live ? 'polite' : undefined}
      aria-atomic={live ? true : undefined}
    >
      {children}
    </h1>
  )
}
