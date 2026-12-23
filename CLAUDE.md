# octopad-web

Landing page for the OctoPad macropad. Vite, three.js, plain JavaScript and CSS. No framework.

## Structure
- `index.html`: all content. `src/style.css`: styles.
- `src/pad.js`: the 3D pad (geometry, materials, lights). Port of `octopad-motion/assets/pad3d.js`.
- `src/main.js`: input, panel, scroll poses (`POSES`), render loop. The loop runs only while something moves.
- `src/video.js`: the adaptive video player (hls.js). `scripts/`: builds the video stream and the loading stills.
- `src/trigger.js`: single, double and hold logic with the firmware timings. `src/keymap.js`: default keymap.
- `deploy/`: nginx container on the homelab behind the Cloudflare tunnel. It proxies GitHub Pages.
- `docs/superpowers/specs/`: design.

## Rules
- Never add an STL of the 3Z3D case, or geometry extracted from it. Its licence forbids sharing. The shell in `pad.js` is our own model.
- Always credit 3Z3D for the case. Never present the case as our own design.
- Facts come from the `octopad-rs` and `octopad-firmware` READMEs only.
- Page copy is English, plain and first person. No em dashes, no hype.
- Main links: the app download, and Instagram @bintang.panjii.

## Loop
`npm test`, `npm run build`, then `npm run preview` and check 1440x900, 390x844, 320x568 and 844x390. Pushing `main` deploys.
