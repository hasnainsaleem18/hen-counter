# Hen Counter app: the contract

Every part of the app is built against this file. If code and this file disagree, one of them is a bug.

## Parts

| Part | Folder | Made with | Job |
|---|---|---|---|
| Web app | `web/` | React, TypeScript, Vite | Counts hens on the phone, keeps records on the phone first, shows the screens |
| Server | `api/` | Laravel 13, PostgreSQL | Accounts, sheds, people, the shared copy of the records, the change log |
| Training | `ml/` | Python on Kaggle | Teaches the counting model |

The files in the root folder are the old site. They stay untouched and live until the new app replaces them.

Rules that never bend:

- Videos and pictures never leave the phone. The server only ever receives numbers, names, dates and an email address.
- The phone saves first and sends later. Every screen works without internet, except signing in, inviting and joining.
- Sending the same change twice has the effect of sending it once.
- A person can only read or change sheds they belong to. For anybody else a shed does not exist (404, not 403).

## Records

A shed's numbers are never stored as totals. They are worked out from its records.

| kind | `n` means | n |
|---|---|---|
| `start` | hens at the beginning, and corrections of the total | 0 to 100000 |
| `new` | new hens | 1 to 100000 |
| `died` | hens that died | 1 to 100000 |
| `count` | hens in one count, those added by hand included; `by_hand` says how many of them | 0 to 100000 |
| `found` | missing hens that are accounted for again | 1 to 100000 |
| `eggs` | eggs added to that day; a correction can be negative | -100000 to 100000 |

- **total** = sum(start) + sum(new) - sum(died).
- **missing** = with C the last `count` (by `at`, then `id`), and only records after C: max(0, total - (C.n + sum(new) - sum(died)) - sum(found)). No count: 0.
- **eggs of a day** = max(0, sum of `eggs` records of that day). Two phones that each add eggs offline are both counted.
- **A day with missing hens** = the last `count` of the day left hens missing at the end of that day.
- `day` is the local date on the phone (`YYYY-MM-DD`), `at` is milliseconds since 1970.
- A counted video sets the eggs of the day to the larger of what is there and what was seen, never the sum.
- Deleted records stay as `deleted: true`, so other phones learn about it. They count for nothing.

## Changes

Every write is a change with its own id, made on the phone. The server keeps all of them in order: this is the change log ("Who changed what") and also what makes sending twice harmless.

```json
{ "id": "uuid", "record": "uuid", "action": "put", "at": 1798291076000, "undoes": null,
  "data": { "kind": "eggs", "n": 2, "by_hand": 0, "day": "2026-12-26", "at": 1798291076000 } }
```

- `action` is `put` (add or edit) or `delete` (`data` is null).
- The kind of a record never changes. A `put` on a deleted record brings it back (this is how undo of a delete works).
- `undoes` is the id of the change that this one takes back, or null.
- Two people changing the same record: the last to arrive wins, and the log keeps both, so nothing is lost silently.

## Server

Base path `/api`. JSON in, JSON out. Errors: `{ "message": "...", "errors": { "field": ["..."] } }`. Sign-in uses a Sanctum cookie session on the same domain: `GET /api/sanctum/csrf-cookie`, then send `X-XSRF-TOKEN`.

| Call | Who | Does |
|---|---|---|
| `GET /api/health` | all | `{ "ok": true }`, checks the database |
| `GET /api/config` | all | `{ "mail": bool }`: can the server send email (for "Forgot your password?") |
| `POST /api/register` `{name,email,password}` | all | 201 `{user}`, signed in |
| `POST /api/login` `{email,password}` | all | `{user}`; wrong: 422 with one message that does not say which part was wrong |
| `POST /api/logout` | signed in | 204 |
| `POST /api/forgot-password` `{email}` | all | always 200, never tells if the email exists |
| `POST /api/reset-password` `{token,email,password}` | all | 200 or 422 |
| `GET /api/me` | signed in | `{ user, sheds: [Shed] }`; 401 when signed out |
| `POST /api/sheds` `{id,name}` | signed in | 201 `{shed}`; same id again by its owner: 200 with the same shed |
| `PATCH /api/sheds/{id}` `{name}` | owner, editor | `{shed}` |
| `POST /api/sheds/{id}/sync` | member | see below |
| `GET /api/sheds/{id}/people` | member | `{ people: [{id,name,role}] }` |
| `PATCH /api/sheds/{id}/people/{user}` `{role}` | owner | `editor` or `viewer`; the owner's own role cannot change |
| `DELETE /api/sheds/{id}/people/{user}` | owner, or the person themselves | 204; the owner cannot leave |
| `POST /api/sheds/{id}/invites` `{role}` | owner | 201 `{ token, expires_at }`; works once, for 7 days; only a hash is stored |
| `GET /api/invites/{token}` | all | `{ shed, from, role }`; used, old or unknown: 404 |
| `POST /api/invites/{token}/accept` | signed in | `{shed}`; already a member: `{shed}` and the invite stays unused |

`User` = `{id,name,email}`. `Shed` = `{id,name,role,people}` (`people` is how many). Roles: `owner`, `editor` (can add and change), `viewer` (can only look). Ids are UUIDs, except user ids, which are ULIDs or UUIDs made by the server.

### Sync

`POST /api/sheds/{id}/sync` with `{ "cursor": 0, "changes": [Change, ...] }`, at most 200 changes.

```json
{ "applied": ["change id"], "refused": [{ "id": "change id", "reason": "not_allowed" }],
  "records": [{ "id": "uuid", "kind": "eggs", "n": 2, "by_hand": 0, "day": "2026-12-26", "at": 0, "by": "user id", "by_name": "Sara", "deleted": false, "rev": 7 }],
  "log": [{ "id": "uuid", "record": "uuid", "action": "add", "before": null, "after": {"kind":"eggs","n":2,"by_hand":0,"day":"2026-12-26","at":0}, "undoes": null, "by": "user id", "by_name": "Sara", "at": 0, "rev": 7 }],
  "cursor": 7, "more": false }
```

- Each shed has a counter `rev`. Every applied change adds one, under a lock on the shed, and stamps the record and the log line. `cursor` is the highest `rev` the phone has seen. The answer holds everything after it, at most 500 revs; `more` says to ask again.
- A change id seen before in this shed is answered as applied and changes nothing.
- Log `action`: `add`, `edit` or `delete` (a put that brings a deleted record back is `add`).
- Reasons to refuse: `not_allowed` (viewer), `invalid` (breaks a rule in this file), `unknown_record` (delete of a record that does not exist). A refused change does not stop the others.
- `at` more than one day in the future is `invalid`.
- Limits: sign in 5 a minute for each email and address, register and forgot-password 5 a minute for each address, sync 120 a minute for each person.

## Phone

- IndexedDB (Dexie) holds sheds, records, the log and an outbox. A write goes into records, log and outbox in one transaction, then the screen updates, then sync runs.
- Without an account the outbox is simply never sent. Making an account sends the shed and everything in it.
- Sync runs after a write, when the internet comes back, when the app is opened or shown, and every 60 seconds while it is on screen. One at a time. Failures wait 2, 4, 8 ... up to 60 seconds.
- 401 while sending: keep everything, ask to sign in again. 404 for a shed: the person was removed; that shed leaves the phone after they are told.
- Signing out removes the account's records from the phone, after a warning if something was not sent yet.

### Backup file

`{ "app": "hen-counter", "v": 2, "shed": { "name": "..." }, "made": 0, "records": [Record without rev, by and deleted] }`

The old site's file is `{ "v": 1, "log": [{id,at,k,n}], "eggs": {"YYYY-MM-DD": n} }` with k in start, new, died, count, found. Its records get ids made from the old ids (UUID v5), so bringing the same file back twice adds nothing twice. Bringing back a backup replaces what the shed holds, after asking. It goes through the same changes as everything else, so it reaches the other phones.

## Counting

The code in `web/src/counter` finds hens in pictures and counts each hen of a sweep once. The method is the one that was tested on real sheds: same settings, same numbers. `web/src/counter/types.ts` is its interface; screens use nothing else from that folder.
