# PLAN

## Status (2026-12-22)
- [x] Page with interactive 3D pad, exploded view, keymap panel, build guide, video, downloads, Instagram section
- [x] Fallback image without WebGL, reduced motion, mobile layout
- [x] GitHub Pages deploy workflow
- [x] Container `octopad-web` on the homelab (`deploy/`), port 10082, proxies GitHub Pages
- [x] Public hostname in the Cloudflare tunnel, plus a proxied CNAME (the wildcard record is not proxied): `octopad.samvivan.my.id` to `http://192.168.0.111:10082`
- [ ] Link to the page from captions and READMEs

## Decisions
- The case shell is modelled in code because the 3Z3D licence forbids sharing the STL.
- `THREE.ColorManagement` is off so colours match the videos (made with three.js r147).
- The video is the v5 render, re-encoded to 1080p.
- The domain goes through the homelab's Cloudflare tunnel, whose routes live at Cloudflare (dashboard or `cf tunnels config`). Do not set a custom domain in GitHub Pages: Pages would then redirect to the domain and the proxy would loop.

## Next step
Point the captions and READMEs to https://octopad.samvivan.my.id.
