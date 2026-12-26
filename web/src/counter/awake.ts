/** Keeps the screen on until the function that it gives back is called. Phones that cannot do that just go on. */
export function keepAwake(): () => void {
  let over = false
  let lock: WakeLockSentinel | null = null
  const ask = async () => {
    // The phone drops the lock when the page is hidden, so ask again each time it is shown.
    if (over || document.hidden || !('wakeLock' in navigator)) return
    try {
      const got = await navigator.wakeLock.request('screen')
      if (over) await got.release()
      else lock = got
    } catch {
      // Refused, for example because the battery is low. Counting works without it.
    }
  }
  void ask()
  document.addEventListener('visibilitychange', ask)
  return () => {
    over = true
    document.removeEventListener('visibilitychange', ask)
    lock?.release().catch(() => {})
    lock = null
  }
}
