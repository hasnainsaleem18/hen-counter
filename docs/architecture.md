# How the Hen Counter is built

This page shows the whole system, from far away to close up. The exact rules between the app and the server are in [`contract.md`](contract.md). If this page and the contract disagree, the contract is right.

The drawings follow the [C4 model](https://c4model.com): first who uses the system, then its large parts, then the inside of one part.

| In the drawings | Means |
|---|---|
| Dark green | A part we build |
| Yellow | A place where something is stored |
| Light grey | A person, a phone, or a simple part |
| Dashed | Planned, does not exist yet |
| Arrow | Who starts it, and what goes along |

## 1. What it has to do

| Needed | So the design has to |
|---|---|
| Count hens and eggs in a crowded shed with a phone | find and follow hens in many pictures, and count each hen once |
| Work where the internet is bad | count and save without internet |
| Never lose a count | save on the phone first, and keep a copy online |
| Keep pictures private | never send a picture or a video anywhere |
| Cost nothing | do the heavy work on the phone, not on a server |
| Work on Android and iPhone | be a website, not two store apps |

It does not keep deaths, new or missing hens, or a total of the flock. It has no sharing between people.

## 2. From far away: who uses it

```mermaid
flowchart TB
  person(["<b>Hen keeper</b><br/>counts and looks back"])
  system["<b>Hen Counter</b><br/>counts hens and eggs<br/>and keeps the counts"]
  mail["<b>Email service</b><br/>sends the link for<br/>a new password"]
  sentry["<b>Sentry</b><br/>sends the makers an email<br/>when something breaks"]

  person -- "films the shed, fixes dots,<br/>saves counts" --> system
  system -. "asks to send a link" .-> mail
  mail -. "email" .-> person
  system -- "what broke and where,<br/>never who" --> sentry

  classDef us fill:#0f3d2a,color:#ffffff,stroke:#0f3d2a
  classDef other fill:#e6ebe5,color:#14211a,stroke:#6b7a70
  classDef planned fill:#ffffff,color:#14211a,stroke:#6b7a70,stroke-dasharray:5 4
  class system us
  class person other
  class mail planned
  class sentry other
```

## 3. The large parts

```mermaid
flowchart TB
  person(["<b>Hen keeper</b>"])

  subgraph phone["On the phone, in the browser"]
    app["<b>Web app</b><br/>React, TypeScript<br/>screens, counting, sending"]
    worker["<b>Counting worker</b><br/>ONNX Runtime Web<br/>finds hens and eggs in a picture"]
    db[("<b>Phone database</b><br/>IndexedDB with Dexie<br/>records and what waits")]
    files[("<b>Saved files</b><br/>service worker and cache<br/>the app and the counting file")]
  end

  subgraph net["On the internet"]
    api["<b>Server</b><br/>Laravel, PHP<br/>accounts, sheds, sync"]
    pg[("<b>Online database</b><br/>PostgreSQL<br/>accounts and records")]
  end

  person -- "films, taps" --> app
  app -- "pictures, only inside the phone" --> worker
  worker -- "places of hens and eggs" --> app
  app -- "saves first, always" --> db
  files -- "opens the app without internet" --> app
  app -- "numbers and dates only,<br/>JSON over HTTPS" --> api
  api -- "SQL" --> pg

  classDef us fill:#0f3d2a,color:#ffffff,stroke:#0f3d2a
  classDef store fill:#ffc629,color:#14211a,stroke:#8a6a00
  classDef other fill:#e6ebe5,color:#14211a,stroke:#6b7a70
  class app,worker,api us
  class db,files,pg store
  class person other
```

The line between the phone and the internet is the important one. **Pictures and videos never cross it.**

## 4. Inside the web app

```mermaid
flowchart TB
  screens["<b>screens</b><br/>Count, Today, History, Shed, account"]
  ui["<b>ui</b><br/>buttons, sheets, words"]
  counter["<b>counter</b><br/>camera, finding hens,<br/>counting each one once"]
  data["<b>data</b><br/>records, waiting changes,<br/>sync, sign-in, backup"]

  screens -- "draws with" --> ui
  screens -- "count this" --> counter
  screens -- "save this, what is there?" --> data

  classDef us fill:#0f3d2a,color:#ffffff,stroke:#0f3d2a
  classDef light fill:#e6ebe5,color:#14211a,stroke:#6b7a70
  class counter,data us
  class screens,ui light
```

- `counter` and `data` do not know each other. Each has one small door: `counter/types.ts` and `data/types.ts`.
- So the way of counting can change without touching a screen or a saved record, and the other way round.

## 5. What happens

### Counting

```mermaid
sequenceDiagram
  actor P as Hen keeper
  participant A as Web app
  participant W as Counting worker
  participant D as Phone database

  P->>A: moves the phone slowly past the hens
  A->>A: keeps the sharp pictures
  loop every kept picture
    A->>W: picture
    W-->>A: places of hens and eggs
  end
  A->>A: follows each hen from picture to picture, counts it once
  A-->>P: number and dots
  P->>A: fixes a wrong dot, saves
  A->>D: the numbers, never the pictures
```

If the graphics chip of the phone gets stuck, a time limit ends the worker. A new worker counts the same pictures with the processor.

### Saving and sending

```mermaid
sequenceDiagram
  actor P as Hen keeper
  participant A as Web app
  participant D as Phone database
  participant S as Server
  participant O as Online database

  P->>A: adds an egg
  A->>D: record and waiting change, in one step
  A-->>P: new number at once
  Note over A,S: later, when there is internet
  A->>S: waiting changes and "I have seen up to 41"
  S->>O: locks the shed, skips changes it knows, writes the rest
  S-->>A: accepted, and everything after 41
  A->>D: removes what was accepted, adds what is new
```

Three things make this safe:

1. **Every change has its own id, made on the phone.** If an answer gets lost, the phone sends again. The server knows the id and does nothing twice.
2. **Every shed has a counter.** The phone asks for everything after the last number it has seen, so a second phone misses nothing.
3. **Eggs are saved as "+2", not as "now 35".** Two phones that both add eggs without internet are both right.

## 6. What is stored online

```mermaid
erDiagram
  users ||--o{ sheds : owns
  sheds ||--o{ records : holds
  sheds ||--o{ changes : "has received"

  users {
    uuid id PK
    string name
    string email "unique, lower case"
    string password "only a hash"
  }
  sheds {
    uuid id PK
    uuid user_id FK
    string name
    bigint rev "goes up with every change"
  }
  records {
    uuid shed_id PK, FK
    uuid id PK "made on the phone"
    string kind "count or eggs"
    int n
    int by_hand
    date day "the day on the phone"
    bigint at
    boolean deleted
    bigint rev
  }
  changes {
    uuid shed_id PK, FK
    uuid id PK
    bigint rev
  }
```

- The hens or eggs of a day are never stored. They are worked out from the records, so they cannot disagree with them.
- The database itself refuses impossible values, such as a count below 0, even if the server has a mistake.
- Laravel's own tables for sign-ins, new passwords and the cache are left out of the drawing.

## 7. Where it runs

```mermaid
flowchart TB
  dev["<b>Pull request</b>"]
  checks["<b>GitHub Actions</b><br/>all checks"]
  phone(["<b>Phone</b>"])

  subgraph vercel["Vercel"]
    web["<b>Web app</b><br/>files"]
    api["<b>Server</b><br/>container"]
  end
  neon[("<b>Neon</b><br/>PostgreSQL")]

  dev --> checks
  checks -- "green and merged" --> vercel
  phone -- "HTTPS" --> web
  phone -- "HTTPS, /api" --> api
  api -- "SQL, encrypted" --> neon

  classDef us fill:#0f3d2a,color:#ffffff,stroke:#0f3d2a
  classDef store fill:#ffc629,color:#14211a,stroke:#8a6a00
  classDef other fill:#e6ebe5,color:#14211a,stroke:#6b7a70
  class checks,web,api us
  class neon store
  class dev,phone other
```

The app and the server share one web address, so the sign-in cookie never has to be opened to another site. [`vercel.json`](../vercel.json) says how. Both the server and the database are in Singapore.

| Version | Comes from | Who can open it | Database |
|---|---|---|---|
| Of a pull request | every push to a branch | only people with a Vercel sign-in to this project | the test copy |
| Test site | every merge into `develop` | the same | the test copy |
| [Real site](https://hen-counter.vercel.app) | every merge into `main`, which only a person does | everybody | the real one |

When nobody uses the server, it stops, and the database sleeps after 5 minutes. The first answer after that took about one second on the test site.

## 8. When something goes wrong

| What happens | What the design does |
|---|---|
| No internet in the shed | Counting and saving go on. Changes wait on the phone. |
| The internet stops while sending | The phone sends the same changes again. Nothing is counted twice. |
| Two phones change the same record | The change that reaches the server last wins. |
| The server is down | The phone tries again after 2, 4, 8 and up to 60 seconds. |
| The online database is brought back from an older copy | Every shed gets a mark. A phone sees the new mark, compares everything, and sends what was lost. See part 11 for what this cannot save. |
| The sign-in ends | Everything stays on the phone, and the app asks to sign in again. |
| The phone is lost | With an account: sign in on another phone. Without one: only a backup file helps. |
| The app or the server breaks | Sentry sends the makers an email. [What to do then](runbooks/README.md). |
| The site cannot be opened | Sentry opens the front page again and again, and sends an email when that fails. |
| Somebody guesses the id of another shed | The answer is "not found", as if it did not exist. |

## 9. Why this way

| Choice | Instead of | Why | What it costs |
|---|---|---|---|
| Count on the phone | Count on a server | Private, free, works without internet | A first download of about 50 MB (60 MB with the graphics chip), and slow phones count slowly |
| Phone saves first | Server saves first | Never waits for the internet | We need our own careful sync |
| Our own small sync | A ready-made sync library | Two kinds of records need little, and we know every rule | We have to test it well ourselves |
| One server program | Many small services | One person can run and understand it | All of it is updated at once |
| PostgreSQL | A database without fixed tables | Locks, and rules inside the database | Every change of the tables needs a migration |
| Ask every 60 seconds | An open line to the server | Simple, and works on every host | A second phone can be up to a minute behind |

## 10. How much it can carry

These are estimates, not measurements.

- **Records:** 10 saves a day are about 3,650 a year for one shed. That is a few megabytes at most.
- **Requests:** an open app asks once a minute. 1,000 phones that are open at the same moment make about 17 requests a second.
- **Counting:** costs the server nothing, however many people count.

## 11. Weak points, and when to change something

- **A browser can delete what a website saved,** for example when the phone is full or the site was not opened for a long time. An account is the real protection. The app offers one, but does not force it.
- **Real phones are not tested yet.** The time limits for the graphics chip are guesses until then.
- **Two parts of Vercel that we use are in beta:** running the app and the server in one project, and running a container. If they fail us, the same container runs on other hosts.
- **A restore can only be repaired from the phones.** What no phone holds any more is lost, and that is at most the time since the last backup. A shed or an account that was made after that backup is gone on the server, and the app then treats it as not in the account any more. So before a restore is used, look for new accounts in the damaged database if it can still be read.
- **A day can be missing after a restore.** A private repository copies the database every night, tries the copy out, encrypts it and keeps it for 90 days. Neon itself can go back 6 hours. What was saved in between is only on the phones. An account that is deleted is still in the copies until the 90 days are over. [How to bring a copy back](runbooks/bring-back.md).
- **The "site is down" alarm only opens the front page.** It does not ask the server, because that would keep the database awake and use up its free hours. When only the server is down, the first phone that gets a wrong answer reports it.
- **The list of received changes only grows.** That is no problem for years. If it becomes one, old ids can be removed after a safe time.
- **Asking every minute** is worth replacing when many people use two phones at once.

## Words

| Word | Meaning |
|---|---|
| **Sync** | Bringing the phone and the server to the same state |
| **Outbox** | The list of changes on the phone that the server does not have yet |
| **Worker** | A part of the web app that works in the background, so the screen does not freeze |
| **Service worker** | A small helper in the browser that opens the app without internet |
| **Migration** | A written step that changes the tables of the database |
