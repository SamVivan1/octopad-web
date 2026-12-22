# PLAN

## Status (2026-12-22)
- [x] Page with interactive 3D pad, exploded view, keymap panel, build guide, video, downloads, Instagram section
- [x] Fallback image without WebGL, reduced motion, mobile layout
- [x] GitHub Pages deploy workflow
- [ ] DNS: CNAME `octopad` to `samvivan1.github.io` in Cloudflare (DNS only), then set the custom domain in Pages
- [ ] Link to the page from captions and READMEs

## Decisions
- The case shell is modelled in code because the 3Z3D licence forbids sharing the STL.
- `THREE.ColorManagement` is off so colours match the videos (made with three.js r147).
- The video is the v5 render, re-encoded to 1080p.

## Next step
Finish the DNS record, then `gh api -X PUT repos/SamVivan1/octopad-web/pages -f cname=octopad.samvivan.my.id`.
