import { useState } from 'react'
import { Stepper } from './Stepper'

interface Props {
  label: string
  /** One of what is counted, such as "hen". */
  thing: string
  value: number
  min?: number
  onChange(value: number): void
}

/** The largest number a record can hold. */
export const MOST = 100_000

/** A number that can be changed one by one, or typed. */
export function NumberField({ label, thing, value, min = 0, onChange }: Props) {
  const [typing, setTyping] = useState<string | null>(null)
  const inside = (n: number) => Math.min(MOST, Math.max(min, n))

  const type = (text: string) => {
    const digits = text.replace(/\D/g, '').slice(0, 6)
    setTyping(digits)
    if (digits) onChange(inside(Number(digits)))
  }
  const step = (by: number) => {
    setTyping(null)
    onChange(inside(value + by))
  }

  const shown = typing ?? String(value)

  return (
    <Stepper
      thing={thing}
      size="large"
      letters={Math.max(1, shown.length)}
      loud
      canLess={value > min}
      canMore={value < MOST}
      onLess={() => step(-1)}
      onMore={() => step(1)}
    >
      <input
        aria-label={label}
        inputMode="numeric"
        autoComplete="off"
        value={shown}
        onFocus={(event) => event.target.select()}
        onChange={(event) => type(event.target.value)}
        onBlur={() => setTyping(null)}
      />
    </Stepper>
  )
}
