# Bring the online database back

**When:** records are gone or wrong online, or the database does not open any more and Neon does not repair it.

**The phones help.** They keep every record they have seen. After a restore they send what the copy does not have. So nobody should delete the app, clear the browser or sign out before this is done. Tell them.

## Which way

| What happened | Take |
|---|---|
| It went wrong less than 6 hours ago, and you know when | A. Neon goes back to that minute. Loses the least. |
| Longer ago, or the Neon project itself is gone | B. A nightly copy. |

In both ways the restored data goes into a **new, empty place**, and the app only moves there when it is ready. The damaged database stays as it is until the end. It is needed when something was forgotten.

## A. Neon goes back

1. Make a branch from the moment before, in the Neon project `hen-counter`. The time is in UTC, five hours behind Pakistan:

       neon branches create --name restored --parent 2026-12-27T10:00:00Z --project-id <id>

2. Mark every shed, with the direct address of `hen_owner` on the new branch:

       docker build -t hen-counter-api api
       docker run --rm -e DB_URL='postgresql://...' hen-counter-api php artisan sheds:mark-restored

3. Go on with "Move the app".

## B. A nightly copy

1. Make an empty database on the Neon branch `main`:

       neon databases create --name hen_counter_restored --owner-name hen_owner --branch main --project-id <id>

   Is the whole project gone? Make a new one as described in [the server's guide](../../api/README.md), with the same users, but without the tables.
2. Get the private repository `hen-counter-backups` and its newest good copy:

       gh repo clone hasnainsaleem18/hen-counter-backups && cd hen-counter-backups
       gh run list --workflow "Daily copy" --status success --limit 5
       gh run download <run number> --name copy --dir copies

3. Bring it back, with the direct address of `hen_owner` for the new database. The key is in `~/.config/hen-counter/backup.key`. On a new laptop, put it there from the password manager first.

       TARGET_URL='postgresql://...' ./bring-back.sh copies/<file>

   It has to say "Every table holds the same as at the moment of the copy" and "Marked sheds". It does both by itself.
4. Was the app updated since that copy? Then run `php artisan migrate --force` as in step A2.

## Move the app

1. If the damaged database can still be read, look for accounts and sheds that are newer than the copy. A restore does not have them, and the phones cannot bring them back.
2. In Vercel, change `DB_URL` for **Production** to the pooled address of `hen_app` in the new place, and deploy again.
3. Open `/api/health`, then the app. Look at one shed on two phones: after a minute both show the same.
4. Change the secret `DB_URL` in `hen-counter-backups` to `hen_backup` in the new place, and run **Daily copy** once by hand.
5. Write down what happened and correct this page. Remove the damaged database only after a week.
