import type { ReactNode, SubmitEvent } from 'react'
import { Button } from '@/ui/Button'
import { Sheet } from '@/ui/Sheet'
import { Wrong } from '@/ui/Wrong'
import { useSaving } from './useSaving'
import styles from './SaveSheet.module.css'

interface FormProps {
  /** What the button says, and does. */
  action: string
  disabled?: boolean
  children: ReactNode
  save(): Promise<unknown>
  onClose(): void
}

interface Props extends FormProps {
  title: string
  /** More buttons under the main one. */
  more?: ReactNode
}

/** A small form on top of the page. It closes when it was saved, and says why when it was not. */
export function SaveSheet({ title, more, onClose, ...form }: Props) {
  return (
    <Sheet title={title} onClose={onClose}>
      {/* Another title is another question, so what went wrong before does not stay. */}
      <Form key={title} onClose={onClose} {...form} />
      {more}
    </Sheet>
  )
}

function Form({ action, disabled, children, save, onClose }: FormProps) {
  const { busy, wrong, run } = useSaving()
  const submit = async (event: SubmitEvent) => {
    event.preventDefault()
    if (await run(save)) onClose()
  }
  return (
    <form className={styles.form} onSubmit={(event) => void submit(event)}>
      {children}
      <Wrong>{wrong}</Wrong>
      <Button type="submit" look="main" disabled={busy || disabled}>
        {action}
      </Button>
    </form>
  )
}
