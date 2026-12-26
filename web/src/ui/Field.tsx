import { useId, useState, type ComponentProps } from 'react'
import { classes } from './classes'
import styles from './Field.module.css'

interface Props extends Omit<ComponentProps<'input'>, 'id' | 'className' | 'onChange' | 'value'> {
  label: string
  value: string
  /** What is wrong with it, said under the box. */
  wrong?: string
  onChange(value: string): void
}

/** A line of text to fill in. A password can be shown while typing. */
export function Field({ label, wrong, type = 'text', onChange, ...rest }: Props) {
  const id = useId()
  const [shown, setShown] = useState(false)
  const secret = type === 'password'
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      <div className={styles.box}>
        <input
          id={id}
          type={secret && shown ? 'text' : type}
          className={classes(styles.input, secret && styles.withButton)}
          aria-invalid={wrong ? true : undefined}
          aria-describedby={wrong ? `${id}-wrong` : undefined}
          onChange={(event) => onChange(event.target.value)}
          {...rest}
        />
        {secret && (
          <button
            type="button"
            className={styles.show}
            aria-pressed={shown}
            aria-label={`Show the ${label.toLowerCase()}`}
            onClick={() => setShown(!shown)}
          >
            {shown ? 'Hide' : 'Show'}
          </button>
        )}
      </div>
      {wrong && (
        <p id={`${id}-wrong`} role="alert" className={styles.wrong}>
          {wrong}
        </p>
      )}
    </div>
  )
}
