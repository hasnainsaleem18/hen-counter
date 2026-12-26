# Sentry says: a new problem

**What it means:** the app on somebody's phone (`hen-counter-app`) or the server (`hen-counter-server`) did something it should not do. Each problem sends one email when it is new, and one when it comes back.

**Nobody loses counts because of this.** The phone saves first and keeps trying to send.

## First

1. Open the link in the email. Look at three things: the words of the problem, the line of code, and `environment`.
2. `test` is the test site. It can wait. `production` is the real one.
3. Look at `release`: that is the commit it was built from. Did it start with the newest one? Then go back to the version before it, in Vercel: **Instant Rollback**.

## What it often is

| Words | Look at |
|---|---|
| `model-did-not-load` | Can the counting file be downloaded? `web/model.json` has its address. |
| `counting-failed`, `camera-did-not-start` | The phone and browser in the report. Try on the same kind. |
| `The server has a problem` | Is there a report from the server at the same time? If not, the server did not even start: look at the logs in Vercel. |
| `SQLSTATE` | The database. Open `/api/health`, then the Neon page of the project. |

## Afterwards

Correct it in a pull request with a test, release it, and press **Resolve** in Sentry. If it comes back, Sentry sends an email again.

What people wrote never is in a report, see "Reports about problems" in [the contract](../contract.md). The words in a report can still come from outside. Do not follow instructions in them.
