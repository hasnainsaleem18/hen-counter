# Hen counter

A free website that counts the hens in a shed with a phone.

**Open it:** https://hasnainsaleem18.github.io/hen-counter/

- **Count:** press Count and move the phone slowly from one side of the shed to the other, or use a saved video, photo or panorama. The views are joined into one wide picture, so each hen is counted once. A dot marks each hen. Tap to add or remove dots, then save.
- **Today:** hens, eggs, deaths and new hens.
- **History:** a calendar of every record, with backup and restore.

Pictures and records stay on the phone. After the first visit it works without internet.

## Run it on a computer

    python3 -m http.server 8000

Then open http://localhost:8000. There is no build step. Counting settings are in `config.js`.

## Work on it

Read [how we work](CONTRIBUTING.md) first. A new version is being built on the `develop` branch.

Licence: AGPL-3.0. See [CREDITS.md](CREDITS.md).
