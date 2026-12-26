import type { Role } from '@/data/types'

/** What a person may do, in the words of the screens. */
export const roleWords: Record<Role, string> = {
  owner: 'Owner',
  editor: 'Can add and change',
  viewer: 'Can only look',
}

export const roleOptions = [
  { value: 'editor', label: roleWords.editor, more: 'Counts, eggs, new hens' },
  { value: 'viewer', label: roleWords.viewer, more: 'Sees the numbers, changes nothing' },
] as const satisfies { value: Role; label: string; more: string }[]
