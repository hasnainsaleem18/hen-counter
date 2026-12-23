# Hen counter

A free website that counts the hens in a shed with a phone.

**Open it:** https://hasnainsaleem18.github.io/hen-counter/

- **Count:** record 10 seconds, or use a saved video or photo. A dot marks each hen. Tap to add or remove dots, then save.
- **Today:** hens, eggs, deaths and new hens.
- **History:** a calendar of every record, with backup and restore.

Pictures and records stay on the phone. After the first visit it works without internet.

## Run it on a computer

    python3 -m http.server 8000

Then open http://localhost:8000. There is no build step. Counting settings are in `config.js`.

Licence: AGPL-3.0. See [CREDITS.md](CREDITS.md).
