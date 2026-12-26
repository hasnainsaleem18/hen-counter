# Sentry says: the site is down

**What it means:** several tries in a row to open https://hen-counter.vercel.app failed.

**Nobody loses counts because of this.** A phone that opened the app before still opens it, counts and saves. Only new visitors and the online copy have to wait.

## First

1. Open the site on a phone with the Wi-Fi off. Does it open? Then it was short. Wait for the email that says it is over.
2. Was a version released today? Go back to the one before: [how](release.md#go-back).
3. Open https://www.vercel-status.com. If Vercel itself has a problem, wait.

## What it often is

| What you see | Look at |
|---|---|
| A Vercel sign-in page | The protection in the settings of the Vercel project was changed. The real site must be open to everybody. |
| `402`, or "deployment is paused" | The free amount of Vercel for this month is used up. |
| `404` with `DEPLOYMENT_NOT_FOUND` | The address does not belong to a version any more. Release again. |
| The app opens, but nothing is sent | This is the server, not the site: open `/api/health`, then [a new problem](new-problem.md). |

## Afterwards

Sentry closes the problem by itself when the site opens again.
