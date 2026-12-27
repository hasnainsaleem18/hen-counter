# Hen counter

A free web app that counts the hens and eggs in a shed with a phone.

- **Count:** move the phone slowly from one side of the shed to the other, or use a saved video or picture. Each hen is counted once and gets a dot. Tap to add or remove a dot, then save.
- **Eggs:** save how many you collected.
- **History:** see, correct or delete every saved count.

It works in the browser of an iPhone or an Android phone, also without internet. Pictures and videos never leave the phone. Counts are saved on the phone, and online if you make an account.

**Open it on your phone: https://hen-counter.vercel.app**

[CHANGELOG.md](CHANGELOG.md) says what is in each version.

## Run it on a computer

You need Docker and Node 22.

1. Start the server and its database: `docker compose up`
2. In a second window: `cd web`, then `npm ci`, `node scripts/get-model.mjs` and `npm run dev`
3. Open http://localhost:5173

## Where things are

| Folder | What is in it |
|---|---|
| [`web`](web) | The app, made with React and TypeScript |
| [`api`](api/README.md) | The server for the accounts, made with Laravel |
| [`ml`](ml/README.md) | The Python scripts that taught the counting model, and where the model files are |
| [`docs`](docs/architecture.md) | How it is built, and why |

Want to change something? Read [how we work](CONTRIBUTING.md) first.

Licence: AGPL-3.0. See [CREDITS.md](CREDITS.md).
