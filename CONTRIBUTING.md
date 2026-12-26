# How we work

Please be kind: read the [code of conduct](CODE_OF_CONDUCT.md).

Every change follows the same steps, however small.

1. **Issue.** Write what we want and how we will know it is done.
2. **Branch.** Start from `develop`. One branch does one job.
3. **Build.** Write the test with the code. Make small commits.
4. **Pull request.** Open it into `develop` and fill in the form.
5. **Checks and review.** Fix what they find.
6. **Merge.** Press the button from the table below. The branch can stay.

Nobody pushes straight to `main` or `develop`. GitHub stops it.

## Branches

| Branch | What it is for |
|---|---|
| `main` | The released version |
| `develop` | The next version |
| `feat/…` | Something new |
| `fix/…` | A repair |
| `chore/…` | Setup and upkeep |
| `docs/…` | Guides only |

A merge into `develop` updates the test site. A merge into `main` puts the new version online for everybody, so only a person does it. [How to release](docs/runbooks/release.md).

## Pull request titles

Start with the kind of change, then say what it does: `feat: undo a wrong count`, `fix: camera stays on after stop`. The kinds are `feat`, `fix`, `docs`, `test` and `chore`.

## Which merge button

| Merging | Button |
|---|---|
| A branch into `develop` or `main` | **Squash and merge** |
| `develop` into `main`, or `main` into `develop` | **Create a merge commit** |

## Never put these in the repository

- Real pictures or videos of a shed
- Passwords, keys or `.env` files
- Names, email addresses or places of real people

Everything here is public, also issues and pull requests.

## What always needs a person's yes

- Putting a version live
- Using a new counting model
- Deleting records

## A new counting model

It must find more real hens with fewer mistakes than the current one, on videos it has never seen, and must not get worse on eggs. The videos are private, so this test runs outside this repository. Write the result in the pull request.

## Writing down choices

If a choice would be hard to change later, add a short note in [`docs/decisions`](docs/decisions/README.md).
