import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

const MOST = 6
const STEP = 1.6

interface Point {
  x: number
  y: number
}

const middle = (a: Touch, b: Touch): Point => ({ x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 })
const apart = (a: Touch, b: Touch) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)

/** Makes the picture inside a scrolling box larger and smaller, with buttons or two fingers. The place looked at stays put. */
export function useZoom() {
  const box = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(1)
  const now = useRef(1)
  const hold = useRef<(Point & { partX: number; partY: number }) | null>(null)

  /** at: the place in the window that stays where it is. */
  const zoomTo = useCallback((wanted: number, at?: Point) => {
    const element = box.current
    const next = Math.min(MOST, Math.max(1, wanted))
    if (!element || next === now.current) return
    const frame = element.getBoundingClientRect()
    const x = at ? at.x - frame.left : element.clientWidth / 2
    const y = at ? at.y - frame.top : element.clientHeight / 2
    hold.current = {
      x,
      y,
      partX: (element.scrollLeft + x) / element.scrollWidth,
      partY: (element.scrollTop + y) / element.scrollHeight,
    }
    now.current = next
    setZoom(next)
  }, [])

  useLayoutEffect(() => {
    const element = box.current
    const place = hold.current
    if (!element || !place) return
    element.scrollTo(place.partX * element.scrollWidth - place.x, place.partY * element.scrollHeight - place.y)
    hold.current = null
  }, [zoom])

  useEffect(() => {
    const element = box.current
    if (!element) return
    let start: { apart: number; zoom: number } | null = null

    const down = (event: TouchEvent) => {
      const [a, b] = event.touches
      start = a && b ? { apart: apart(a, b), zoom: now.current } : null
    }
    const move = (event: TouchEvent) => {
      const [a, b] = event.touches
      if (!start || !a || !b) return
      event.preventDefault()
      zoomTo((start.zoom * apart(a, b)) / start.apart, middle(a, b))
    }
    // Two fingers on the pad of a laptop arrive as a wheel with the control key.
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return
      event.preventDefault()
      zoomTo(now.current * Math.exp(-event.deltaY / 100), { x: event.clientX, y: event.clientY })
    }
    element.addEventListener('touchstart', down, { passive: true })
    element.addEventListener('touchmove', move, { passive: false })
    element.addEventListener('wheel', wheel, { passive: false })
    return () => {
      element.removeEventListener('touchstart', down)
      element.removeEventListener('touchmove', move)
      element.removeEventListener('wheel', wheel)
    }
  }, [zoomTo])

  return {
    /** Goes on the scrolling box. */
    box,
    zoom,
    canGrow: zoom < MOST,
    canShrink: zoom > 1,
    grow: () => zoomTo(now.current * STEP),
    shrink: () => zoomTo(now.current / STEP),
  }
}
