import { useLayoutEffect, useRef } from 'react'

/** Puts a picture that the counter made on the page. */
export function PictureView({ picture, className }: { picture: HTMLCanvasElement | null; className?: string }) {
  const place = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (picture) place.current?.replaceChildren(picture)
    else place.current?.replaceChildren()
  }, [picture])
  return <div ref={place} className={className} aria-hidden="true" />
}
