# Release a version, or go back

## Release

1. **Number.** In a pull request into `develop`: put the new version at the top of `CHANGELOG.md` and into `web/package.json`.
2. **Try it.** Open the test site on a real phone. Count, save, sign in.
3. **Tables.** Is there a new file in `api/database/migrations`? Update the real database first: [how](../../api/README.md#put-it-online).
4. **Merge** `develop` into `main` with **Create a merge commit**. A few minutes later the version is online.
5. **Look.** Open the site and `/api/health`. Then make a release on GitHub with the same number.

## Go back

1. In Vercel, open the project and choose **Instant Rollback**, or run `vercel rollback`. That takes seconds and builds nothing.
2. Open the site and `/api/health`.
3. Correct the problem in a new version. After a rollback Vercel does not put new versions online by itself: the first one has to be promoted by hand, with `vercel promote`.

The database does not go back with the app. That is why a change to the tables must also work with the version before it. If records are damaged, see [Bring the online database back](bring-back.md).
