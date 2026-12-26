import { useId } from 'react'
import styles from './Choice.module.css'

interface Props<T extends string> {
  /** The question. Read out before the answers. */
  legend: string
  /** Keep the question only for screen readers, when the heading above already asks it. */
  quietLegend?: boolean
  value: T | null
  options: readonly { value: NoInfer<T>; label: string; more?: string }[]
  onChange(value: NoInfer<T>): void
}

/** One answer out of a few. */
export function Choice<T extends string>({ legend, quietLegend, value, options, onChange }: Props<T>) {
  const name = useId()
  return (
    <fieldset className={styles.choice}>
      <legend className={quietLegend ? 'spoken' : styles.legend}>{legend}</legend>
      {options.map((option) => (
        <label key={option.value} className={styles.option}>
          <input type="radio" name={name} checked={option.value === value} onChange={() => onChange(option.value)} />
          <span>
            <b>{option.label}</b>
            {option.more && <small>{option.more}</small>}
          </span>
        </label>
      ))}
    </fieldset>
  )
}
