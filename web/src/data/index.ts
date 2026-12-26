/** The door of the data layer. Screens import from here and from types.ts, never from the files behind it. */
import * as backup from './backup.ts'
import { phone } from './phone.ts'
import type { Backup } from './types.ts'

export { useActions, useDay, useMonth, useSheds, useSync, useToday } from './hooks.ts'
export { acceptInvite, lookUpInvite, usePeople } from './people.ts'
export { DataProvider, useSession } from './session.tsx'
export { readBackup } from './backup.ts'

export const makeBackup = (shedId: string): Promise<{ name: string; blob: Blob }> => backup.makeBackup(phone.db, shedId)

export async function bringBack(shedId: string, from: Backup): Promise<void> {
  await backup.bringBack(phone.db, shedId, from)
  phone.sync.wrote(0)
}
