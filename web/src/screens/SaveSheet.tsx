import type { ReactNode, SubmitEvent } from 'react'
import { Button } from '@/ui/Button'
import { Sheet } from '@/ui/Sheet'
import { Wrong } from '@/ui/Wrong'
import { useSaving } from './useSaving'
import styles from './SaveSheet.module.css'

interface Props {
  title: string
  /** What the button says, and does. */
  action: string
  disabled?: boolean
  children: ReactNode
  /** More buttons under the main one. */
  more?: ReactNode
  save(): Promise<unknown>
  onClose(): void
}

/** A small form on top of the page. It closes when it was saved, and says why when it was not. */
export function SaveSheet({ title, action, disabled, children, more, save, onClose }: Props) {
  const { busy, wrong, run } = useSaving()
  const submit = async (event: SubmitEvent) => {
    event.preventDefault()
    if (await run(save)) onClose()
  }
  return (
    <Sheet title={title} onClose={onClose}>
      <form className={styles.form} onSubmit={(event) => void submit(event)}>
        {children}
        <Wrong>{wrong}</Wrong>
        <Button type="submit" look="main" disabled={busy || disabled}>
          {action}
        </Button>
      </form>
      {more}
    </Sheet>
  )
}
