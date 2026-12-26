# Hen Counter app: the contract

Every part of the app is built against this file. If code and this file disagree, one of them is a bug.

## What the app does

It counts hens and eggs, and keeps the counts. A person can fix a wrong dot, save a count with its date, and see, correct or delete what was saved. Records are saved on the phone, and online in the person's own account.

It does not keep a total of the flock, deaths, new hens or missing hens, it has no sharing between people, and it draws no charts.

## Parts

| Part | Folder | Made with | Job |
|---|---|---|---|
| Web app | `web/` | React, TypeScript, Vite | Counts hens on the phone, keeps records on the phone first, shows the screens |
| Server | `api/` | Laravel 13, PostgreSQL | Accounts, sheds and the online copy of the records |
| Training | `ml/` | Python on Kaggle | Teaches the counting model |

Rules that never bend:

- Videos and pictures never leave the phone. The server only ever receives numbers, names, dates and an email address.
- A report about a problem says what broke, never who it happened to. See "Reports about problems".
- The phone saves first and sends later. Every screen works without internet, except making an account, signing in and a new password.
- Sending the same change twice has the effect of sending it once.
- A shed belongs to one account. Only that account can read or change it. For anybody else it does not exist (404, not 403).

## Records

Numbers of a day are never stored as totals. They are worked out from the records.

| kind | `n` means | n |
|---|---|---|
| `count` | hens in one count, those added by hand included; `by_hand` says how many of them (0 to `n`) | 0 to 100000 |
| `eggs` | eggs added to that day; a correction can be negative; `by_hand` is 0 | -100000 to 100000 |

- **last count** = the last `count` (by `at`, then `id`). The hens of a day are the last `count` of that day; without one there is no number, which is not the same as 0.
- **eggs of a day** = max(0, sum of `eggs` records of that day). Without one there is no number, and the history shows a dash. Two phones that each add eggs offline are both counted.
- `day` is the local date on the phone (`YYYY-MM-DD`), `at` is milliseconds since 1970.
- A counted video sets the eggs of the day to the larger of what is there and what was seen, never the sum.
- Deleted records stay as `deleted: true`, so other phones learn about it. They count for nothing.

## Changes

Every write is a change with its own id, made on the phone. The server remembers the ids of all of them, which makes sending twice harmless.

```json
{ "id": "uuid", "record": "uuid", "action": "put", "at": 1798291076000,
  "data": { "kind": "eggs", "n": 2, "by_hand": 0, "day": "2026-12-26", "at": 1798291076000 } }
```

- `action` is `put` (add or edit) or `delete` (`data` is null).
- The kind of a record never changes. A `put` on a deleted record brings it back (this is how a backup restores it).
- Two phones changing the same record: the last to arrive wins.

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
| `POST /api/sheds` `{id,name}` | signed in | 201 `{shed}`; same id again by its owner: 200 with the same shed; somebody else's id: 404 |
| `PATCH /api/sheds/{id}` `{name}` | its owner | `{shed}` |
| `POST /api/sheds/{id}/sync` | its owner | see below |

`User` = `{id,name,email}`. `Shed` = `{id,name}`. Ids are UUIDs, except user ids, which are ULIDs or UUIDs made by the server.

### Sync

`POST /api/sheds/{id}/sync` with `{ "cursor": 0, "changes": [Change, ...] }`, at most 200 changes.

```json
{ "applied": ["change id"], "refused": [{ "id": "change id", "reason": "invalid" }],
  "records": [{ "id": "uuid", "kind": "eggs", "n": 2, "by_hand": 0, "day": "2026-12-26", "at": 0, "deleted": false, "rev": 7 }],
  "cursor": 7, "more": false,
  "restores": [{ "id": "uuid", "rev": 5 }] }
```

- Each shed has a counter `rev`. Every applied change adds one, under a lock on the shed, and stamps the record. `cursor` is the highest `rev` the phone has seen. The answer holds everything after it, at most 500 revs; `more` says to ask again.
- `restores` lists every time the database was brought back from a backup, oldest first, with the `rev` the shed had in that backup. `php artisan sheds:mark-restored` adds the entry, before anybody uses the database again. The phone keeps the list. When the answer has another list, phone and server hold two copies that split at the smallest `rev` that only one of the lists has. The phone then settles nothing from this answer, fetches everything from the beginning, and compares:
  - The server's version is from before the split and the phone has seen it: if the phone holds something else, that was lost, and is sent as a new change.
  - The server's version is from after the split: the server's wins.
- A cursor higher than the shed's `rev` means the same without a mark. The answer then starts from the beginning and holds a lower cursor. This only catches a restore as long as the numbers have not caught up.
- An applied change leaves the outbox only with an answer whose `more` is false, because its record may come later.
- A change id seen before in this shed is answered as applied and changes nothing.
- Reasons to refuse: `invalid` (breaks a rule in this file), `unknown_record` (delete of a record that does not exist). A refused change does not stop the others.
- `at` more than one day in the future is `invalid`.
- Limits: sign in 5 a minute for each email and address, register and forgot-password 5 a minute for each address, sync 120 a minute for each person.

## Phone

- IndexedDB (Dexie) holds sheds, records and an outbox. A write goes into records and outbox in one transaction, then the screen updates, then sync runs.
- Without an account the outbox is simply never sent. Making an account sends the shed and everything in it.
- Sync runs after a write, when the internet comes back, when the app is opened or shown, and every 60 seconds while it is on screen. One at a time. Failures wait 2, 4, 8 ... up to 60 seconds.
- 401 while sending: keep everything, ask to sign in again. 404 for a shed: it is not in this account any more; it leaves the phone after the person is told.
- Signing out removes the account's records from the phone, after a warning if something was not sent yet.

### Reports about problems

When the app or the server breaks, it tells [Sentry](https://sentry.io), and Sentry sends the makers an email. A report holds only:

- what went wrong and where in the code, with every email address replaced by `[email]`, and without the row that PostgreSQL repeats in its messages
- the time, the version, and whether it is the real site or the test site
- from the app: the page without anything after the `?`, and the browser's description of itself
- from the server: the address as it is written in `routes/api.php`, so `sheds/{shed}` and not the id

Never pictures, recordings of the screen, names, counts, cookies, what was typed or pressed, or the internet address. Two lists of allowed fields make sure of it: `web/src/alerts/sentry.ts` and `api/app/Support/ProblemReport.php`. Sentry sees the internet address a report comes from, as every website does. Both projects there are set to keep neither the address nor the city that goes with it (**Security & Privacy**: no IP addresses, and a rule that removes `$user.geo`). Ordinary things are not reported: no internet, a wrong password, a blocked camera, a full phone. Without an address for the reports (`VITE_SENTRY_DSN`, `SENTRY_LARAVEL_DSN`) nothing is sent, as on a laptop and in the tests.

### Backup file

`{ "app": "hen-counter", "v": 2, "shed": { "name": "..." }, "made": 0, "records": [Record without rev and deleted] }`

The old site's file is `{ "v": 1, "log": [{id,at,k,n}], "eggs": {"YYYY-MM-DD": n} }` with k in start, new, died, count, found. Only its counts and eggs are brought over. These records get ids made from the old ids (UUID v5), so bringing the same file back twice adds nothing twice. Bringing back a backup replaces what the shed holds, after asking. It goes through the same changes as everything else, so it reaches the other phones.

## Counting

The code in `web/src/counter` finds hens in pictures and counts each hen of a sweep once. The method is the one that was tested on real sheds: same settings, same numbers. `web/src/counter/types.ts` is its interface; screens use nothing else from that folder.
