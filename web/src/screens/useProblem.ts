import { useSheds, useSync } from '@/data'

/**
 * Why the records of this shed do not reach the family, when that is not just the internet. A person who may usually
 * change things and suddenly may not was removed from the shed.
 */
export function useProblem(): 'removed' | 'not-sent' | null {
  const { state } = useSync()
  const { current, canEdit } = useSheds()
  if (state !== 'problem' || !current) return null
  return current.role !== 'viewer' && !canEdit ? 'removed' : 'not-sent'
}
