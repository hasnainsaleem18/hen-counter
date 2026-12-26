/** The white hen of the shed sign. Decoration only. */
export function Hen({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 100 100" className={className}>
      <path d="M41 82v13M55 82v13" stroke="#d98a1f" strokeWidth="3.5" fill="none" />
      <path
        d="M17 27c1-9 12-14 19-9 7 4 8 12 12 18 7 8 19 7 27 1 7-6 12-14 21-16-2 6 0 9 4 11-5 3-4 7-2 10-5 2-6 5-7 9-4 17-22 26-38 25-20-1-36-13-36-30 0-7-1-12 0-19z"
        fill="#fffaf0"
      />
      <path d="M44 50c10-6 26-5 35 1-4 13-24 17-35 8-3-3-3-6 0-9z" opacity=".13" />
      <path d="M20 18c-5-6-1-11 4-8 0-7 7-8 8-2 5-4 10 0 7 6 4 0 3 5 0 6-6-4-13-6-19-2z" fill="#cf2e22" />
      <path d="m17 27-9 5 10 3z" fill="#e8a02c" />
      <path d="M18 36c-4 5-2 10 2 10 4-1 4-7-2-10z" fill="#cf2e22" />
      <circle cx="26" cy="26" r="2.2" fill="#1a1a1a" />
    </svg>
  )
}
