import type { Phone } from './account.ts'
import { createApi } from './api.ts'
import { HenDb } from './db.ts'
import { createSync } from './sync.ts'

const db = new HenDb()
const api = createApi()

/** This phone: the one database, the one way to the server, and the one sync of this page. */
export const phone: Phone = { db, api, sync: createSync({ db, api }) }
