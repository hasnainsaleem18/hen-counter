# Hen counter: the server

It keeps the accounts, their sheds, and the online copy of the records. It never gets pictures or videos.
What it answers to which call is written in [`docs/contract.md`](../docs/contract.md).

Made with Laravel 13, PHP 8.4, PostgreSQL 17 and FrankenPHP. You only need Docker.

## Run it

From the folder above this one:

    docker compose up

The first time takes a few minutes. Then open http://localhost:8000/api/health. It should say `{"ok":true}`.
Changed code works at once. To start again with an empty database: `docker compose down --volumes`.

Emails are not sent on a laptop. They are written to the log: `docker compose logs api`.

## Test it

While it runs:

    docker compose exec api composer check

This checks the style (Pint), the types (Larastan) and runs the tests (Pest). Only the tests:
`docker compose exec api vendor/bin/pest`. To correct the style: `docker compose exec api vendor/bin/pint`.

The tests use their own database, `hen_counter_test`, never the one you work with. Those in `tests/Live` talk to a
running server, to see what happens when two requests arrive at the same moment.

## Where things are

| Folder | What is in it |
|---|---|
| `routes/api.php` | Every address, and who may use it |
| `app/Actions` | The one thing that needs care: sync |
| `app/Sync` | What a change is, and how a batch of them is worked out |
| `database/migrations` | The tables, with the rules of the contract as database checks |
| `docker` | Settings of the web server and PHP |

## Put it online

On Vercel, [`vercel.json`](../vercel.json) in the folder above runs this server next to the app. The variables below are
in the settings of the Vercel project. "Preview" there means the test site, "Production" the real one. The steps are the same on any other host.

`Dockerfile` makes an image that runs anywhere, also with a disk it cannot write to. It listens on the port in `PORT`,
or on 80.

1. Make a key, once: `docker compose exec api php artisan key:generate --show`. Whoever changes it later signs
   everybody out.
2. Set the variables below.
3. Update the tables **before** the new version gets visitors. The server never does this by itself:

       docker build -t hen-counter-api api
       docker run --rm -e DB_URL='postgresql://...' hen-counter-api php artisan migrate --force

   With Neon, use the direct address of the owner here (without `-pooler`). First on the test copy, then on the real one.
4. Release, then open `/api/health`.

To go back, release the version before. So a change to the tables must also work with the version before it: add
first, remove in a later release.

The server believes the visitor's address that the platform sends along, because the limits on tries need it. So it
must only be reachable through the platform, never directly.

### The online database

It is a Neon project in Singapore with PostgreSQL 17, the same version as on a laptop. It has two branches, which are
two separate copies: `main` is the real one, `test` is for trying things out.

Each copy has three users, and every password is different:

| User | May | Used for |
|---|---|---|
| `hen_owner` | change tables | only `php artisan migrate`, over the direct address |
| `hen_app` | read, add, change and delete rows | the running server, over the pooled address |
| `hen_backup` | read | the nightly copy, over the direct address |

So somebody who breaks in through the server cannot remove or change a table. The rows are still in reach, which is why
the backups matter: [how to bring one back](../docs/runbooks/bring-back.md). New tables are open to `hen_app` and
`hen_backup` without an extra step, as long as `hen_owner` makes them.

Neon lets a read-only user read tables, but not the counters that number their rows, and a copy needs both. So after
making `hen_backup`, run this once as `hen_owner`:

    GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO hen_backup;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON SEQUENCES TO hen_backup;

To try the app with the test copy, start the image with `PORT=8080` and the `DB_URL` of `hen_app` on `test`, and
publish it on port 8010. Then, in `web`: `API_URL=http://127.0.0.1:8010 npm run test:e2e:server`. Delete the made-up
accounts (`@example.com`) afterwards. Never run these tests with the real database.

### Variables

| Name | Value |
|---|---|
| `APP_KEY` | The key from step 1. Secret. |
| `DB_URL` | The address of the database. With Neon: the pooled one (with `-pooler`) of `hen_app`, with `sslmode=require`. Secret. |
| `APP_ENV` | `production` |
| `APP_DEBUG` | `false` |
| `APP_URL` | The address of the web app, like `https://hens.example.com`. Links in emails start with it. |
| `LOG_CHANNEL` | `stderr` |
| `SESSION_DRIVER`, `CACHE_STORE` | `database` |
| `QUEUE_CONNECTION` | `sync` |
| `SENTRY_LARAVEL_DSN` | Where reports about problems go, from the Sentry project `hen-counter-server`. Not a secret. Without it nothing is sent. |
| `VITE_SENTRY_DSN` | The same for the app, from `hen-counter-app`. It is read when the app is built. |
| `PORT` | Optional. `8080` is the safe choice where a program may not use low ports. |

Only when it should send emails for forgotten passwords. Without `MAIL_MAILER` the app does not offer it:

| Name | Value |
|---|---|
| `MAIL_MAILER` | `smtp`. Never `log` online: the links would be in the log. |
| `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD` | From the email service |
| `MAIL_FROM_ADDRESS` | The sender, like `hello@example.com` |
