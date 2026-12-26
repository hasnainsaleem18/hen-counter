import { useState } from 'react'
import { Stepper } from './Stepper'

interface Props {
  label: string
  /** One of what is counted, such as "hen". */
  thing: string
  value: number
  min?: number
  max?: number
  size?: 'middle' | 'large'
  describedBy?: string
  onChange(value: number): void
}

/** The largest number a record can hold. */
export const MOST = 100_000

/** A number that can be changed one by one, or typed. */
export function NumberField({
  label,
  thing,
  value,
  min = 0,
  max = MOST,
  size = 'large',
  describedBy,
  onChange,
}: Props) {
  const [typing, setTyping] = useState<string | null>(null)
  const inside = (n: number) => Math.min(max, Math.max(min, n))

  const type = (text: string) => {
    const digits = text.replace(/\D/g, '').slice(0, 6)
    setTyping(digits)
    if (digits) onChange(inside(Number(digits)))
  }
  const step = (by: number) => {
    setTyping(null)
    onChange(inside(value + by))
  }

  return (
    <Stepper
      thing={thing}
      size={size}
      loud
      canLess={value > min}
      canMore={value < max}
      onLess={() => step(-1)}
      onMore={() => step(1)}
    >
      <input
        aria-label={label}
        aria-describedby={describedBy}
        inputMode="numeric"
        autoComplete="off"
        value={typing ?? String(value)}
        onFocus={(event) => event.target.select()}
        onChange={(event) => type(event.target.value)}
        onBlur={() => setTyping(null)}
      />
    </Stepper>
  )
}
