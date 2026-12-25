Sync the OctoPad website docs with the latest software and firmware changes:

1. Check recent commits and changes in `../octopad-rs` and `../octopad-firmware`.
2. Run `npm run docs:sync` to update `src/docs/versions.json`.
3. Update the affected Markdown pages in `src/docs/content/` and `src/docs/content/changelog.md` (and `index.html` or `src/keymap.js` if top-level features or defaults changed). Keep zero em dashes and no hype.
4. Run `npm run docs:check && npm test && npm run build`.
