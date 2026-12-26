# Sentry says: `daily-copy` missed or failed

**What it means:** there is no good copy of the real database from last night. The app works as always.

**It can wait until today's evening, not until next week.** Without copies only the last 6 hours can be brought back.

## First

1. Open the runs of **Daily copy** in the private repository `hen-counter-backups`. Is there one from last night?
2. No run: GitHub was late or left it out, which happens. Start it by hand with **Run workflow**.
3. A red run: open the step that failed.

| Step | Look at |
|---|---|
| Copy, try out, encrypt: `password authentication failed` | The password of `hen_backup` was changed. Put the new address into the secret `DB_URL`. |
| … `exceeded the quota` | The free hours of Neon are used up. The app is down too. |
| … `permission denied` | A table or a counter that `hen_backup` may not read. The two lines in [the server's guide](../../api/README.md) give the right. |
| … lines with `<` and `>` | The copy did not hold the same as the database. Do not use it. Run it again, and find out why if it happens twice. |
| upload | The free space for files at GitHub is used up. |

## Afterwards

Run it by hand until it is green. Sentry closes the problem by itself with the next good copy.
