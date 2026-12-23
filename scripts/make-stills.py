"""Renders every picture of the pad on the page: the loading stills, the no-WebGL fallback and the share image. Run it after a change to the pad or its hero pose.
Give changed pictures a new name (here and in index.html): Cloudflare keeps the old ones for hours.
Needs: npm run preview -- --port 4179, and Python with playwright and pillow."""
import io
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

out = Path(__file__).parent.parent / "public" / "media"
HIDE = "body::before, body > *:not(#pad) { visibility: hidden !important } html, body { background: transparent !important }"
# name, viewport, pad centre and pad width in px (from POSES.hero in main.js). On phones the hero .slot gives both.
SHOTS = [("wide", (1440, 900), (.5, .55), lambda w, h: min(.46 * w, .74 * h)),
         ("narrow", (390, 844), None, None)]
with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge", args=["--use-angle=d3d11"])
    for name, (w, h), (cx, cy), width in SHOTS:
        g = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=2)
        g.goto("http://localhost:4179/")
        g.wait_for_selector("html.is-3d", timeout=30000)
        g.wait_for_timeout(2500)
        g.add_style_tag(content=HIDE)
        im = Image.open(io.BytesIO(g.screenshot(omit_background=True))).convert("RGBA")
        if not width:
            box = g.evaluate("(() => { const b = document.querySelector('#hero .slot').getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2, b.width] })()")
            cx, cy, width = box[0] / w, box[1] / h, lambda *_: box[2]
        side = 1.5 * width(w, h) * 2
        x, y = cx * w * 2 - side / 2, cy * h * 2 - side / 2
        if name == "wide":
            pw = width(w, h) * 2  # fallback: the pad fills half of a 3:2 picture
            box = (cx * w * 2 - pw, cy * h * 2 - pw * 2 / 3, cx * w * 2 + pw, cy * h * 2 + pw * 2 / 3)
            im.crop(tuple(map(round, box))).resize((1200, 800), Image.LANCZOS).quantize(256, method=Image.Quantize.FASTOCTREE).save(out / "pad-black.png", optimize=True)
        im = im.crop((round(x), round(y), round(x + side), round(y + side))).resize((1000, 1000), Image.LANCZOS)
        im.save(out / f"still-{name}-black.webp", quality=82, method=6)
        print(name, (out / f"still-{name}-black.webp").stat().st_size)
    g = b.new_page(viewport={"width": 1200, "height": 630})
    g.goto("http://localhost:4179/")
    g.wait_for_selector("html.is-3d", timeout=30000)
    g.wait_for_timeout(2500)
    g.add_style_tag(content=".top, .hero-foot { visibility: hidden }")
    g.screenshot(path=out / "og-black.jpg", type="jpeg", quality=88)
    b.close()
