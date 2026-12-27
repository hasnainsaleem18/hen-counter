import { memo } from 'react'
import { drawing, eggs, hens, unsureHens } from '../count/drawn-shed'

const kinds = [
  { places: hens, color: 'var(--hen)' },
  { places: unsureHens, color: 'var(--unsure)' },
  { places: eggs, color: 'var(--egg)' },
]

/** A dot on every hen and egg of the drawn shed. */
export const DrawnDots = memo(function DrawnDots({ className }: { className?: string }) {
  return (
    <svg viewBox={`0 0 ${drawing.width} ${drawing.height}`} className={className} aria-hidden="true">
      {kinds.map(({ places, color }) => (
        <g key={color} fill={color} stroke="#fff" strokeWidth="2.6">
          {places.map(([x, y]) => (
            <circle key={`${x} ${y}`} cx={x} cy={y} r="8.5" />
          ))}
        </g>
      ))}
    </svg>
  )
})
