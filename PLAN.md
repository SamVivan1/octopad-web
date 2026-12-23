# PLAN

## Status (2026-12-23)
- [x] Page with interactive 3D pad, exploded view, keymap panel, build guide, video, downloads, Instagram section
- [x] Fallback image without WebGL, reduced motion, mobile layout
- [x] GitHub Pages deploy workflow
- [x] Container `octopad-web` on the homelab (`deploy/`), port 10082, proxies GitHub Pages
- [x] Public hostname in the Cloudflare tunnel, plus a proxied CNAME (the wildcard record is not proxied): `octopad.samvivan.my.id` to `http://192.168.0.111:10082`
- [ ] Link to the page from captions and READMEs

## Decisions
- The case shell is modelled in code because the 3Z3D licence forbids sharing the STL.
- `THREE.ColorManagement` is off so colours match the videos (made with three.js r147).
- The video is the v5 render as an HLS stream in four sizes (`scripts/encode-video.sh`), served from the homelab. A single 1080p MP4 stalled below about 2.5 Mbit/s.
- Lenis turns wheel steps into a glide. Pinned content eases in and out (`easePins`), so its speed never jumps.
- A still of the pad stands in until the 3D view is ready (`scripts/make-stills.py`). Rebuild it after a change to the pad or its hero pose.
- The case is black. The tour video still shows the older grey render.
- Phones (`max-width: 860px` or `max-height: 540px`, the same query in `style.css`, `main.js` and `index.html`): the canvas is part of the page and moves between the `.slot` boxes, so the pad never covers text. The slot sets the place and width of the pad.
- `pad.lower()` drops the resolution when frames take longer than 22 ms.
- The domain goes through the homelab's Cloudflare tunnel, whose routes live at Cloudflare (dashboard or `cf tunnels config`). Do not set a custom domain in GitHub Pages: Pages would then redirect to the domain and the proxy would loop.

## Next step
Point the captions and READMEs to https://octopad.samvivan.my.id.
