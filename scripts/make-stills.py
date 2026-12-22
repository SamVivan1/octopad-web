"""Renders the stills shown while the 3D pad loads. Run it after a change to the pad or its hero pose.
Needs: npm run preview -- --port 4179, and Python with playwright and pillow."""
import io
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

out = Path(__file__).parent.parent / "public" / "media"
HIDE = "body::before, body > *:not(#pad) { visibility: hidden !important } html, body { background: transparent !important }"
# name, viewport, pad centre and pad width in px (from POSES.hero in main.js)
SHOTS = [("wide", (1440, 900), (.5, .55), lambda w, h: min(.46 * w, .74 * h)),
         ("narrow", (390, 844), (.5, .46), lambda w, h: min(.88 * w, .6 * h))]
with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge", args=["--use-angle=d3d11"])
    for name, (w, h), (cx, cy), width in SHOTS:
        g = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=2)
        g.goto("http://localhost:4179/")
        g.wait_for_selector("html.is-3d", timeout=30000)
        g.wait_for_timeout(2500)
        g.add_style_tag(content=HIDE)
        im = Image.open(io.BytesIO(g.screenshot(omit_background=True))).convert("RGBA")
        side = 1.5 * width(w, h) * 2
        x, y = cx * w * 2 - side / 2, cy * h * 2 - side / 2
        im = im.crop((round(x), round(y), round(x + side), round(y + side))).resize((1000, 1000), Image.LANCZOS)
        im.save(out / f"still-{name}.webp", quality=82, method=6)
        print(name, (out / f"still-{name}.webp").stat().st_size)
    b.close()
