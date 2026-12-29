import Lenis from 'lenis';
import { setupVideo } from './video.js';
import { createTrigger, HOLD_MS } from './trigger.js';
import { KEYS, TRIGGERS, TRIGGER_NAMES, describe } from './keymap.js';
import { setupHardwareUI } from './hardware-ui.js';

const $ = (s) => document.querySelector(s);
const root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const narrow = matchMedia('(max-width: 860px), (max-height: 540px)');
const state = { ha: false, host: 1, selected: 7 };
let pad = null;

/* ---------- keys: one path for the 3D pad, the panel and the keyboard ---------- */

const keyButtons = KEYS.map((k, i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.innerHTML = `<b>${k.id}</b><span></span>`;
  b.addEventListener('pointerdown', (e) => { if (e.button === 0) keyDown(i, `p${e.pointerId}`); });
  // Enter, Space and assistive technology arrive as a click without a pointer.
  b.addEventListener('click', (e) => { if (e.detail === 0) { trigger(i, 'single'); flash(i); } });
  b.addEventListener('contextmenu', (e) => e.preventDefault());
  $('#keys').append(b);
  return b;
});

const engines = KEYS.map((_, i) => createTrigger((kind) => trigger(i, kind)));
const held = new Map(); // input source -> key
const pulseTimers = KEYS.map(() => []);
let pressStart = 0;

function clearPulse(i) {
  for (const id of pulseTimers[i]) clearTimeout(id);
  pulseTimers[i] = [];
}

function pulsePhysicalKey(i, kind) {
  clearPulse(i);
  const later = (fn, ms) => pulseTimers[i].push(setTimeout(fn, ms));
  setDown(i, true);
  if (kind === 'double') {
    later(() => setDown(i, false), 110);
    later(() => setDown(i, true), 185);
    later(() => setDown(i, false), 295);
  } else if (kind === 'hold') {
    later(() => setDown(i, false), 420);
  } else {
    later(() => setDown(i, false), 180);
  }
}

function setDown(i, on) {
  keyButtons[i].classList.toggle('down', on);
  if (pad) pad.keys[i].target = on ? 1 : 0;
  wake();
}
function keyDown(i, source) {
  if (held.has(source)) return;
  held.set(source, i);
  pressStart = performance.now();
  engines[i].press();
  setDown(i, true);
}
function keyUp(source, cancelled) {
  const i = held.get(source);
  if (i === undefined) return;
  held.delete(source);
  if (cancelled) engines[i].cancel(); else engines[i].release();
  setDown(i, false);
  setTimeout(() => { if (!held.size) $('#m-fill').style.transform = 'scaleX(0)'; }, 500);
}
function flash(i) {
  setDown(i, true);
  setTimeout(() => setDown(i, false), 140);
}

function trigger(i, kind, opts = {}) {
  const action = describe(i, kind, state.ha);
  $('#r-trigger').textContent = opts.fromHardware ? `${TRIGGER_NAMES[kind]} · Hardware` : TRIGGER_NAMES[kind];
  $('#r-action').textContent = `${KEYS[i].id}, the ${KEYS[i].letter} key. ${action || 'This slot is free by default.'}`;
  state.selected = i;
  renderPanel(kind);
  if (opts.fromHardware || i !== 0) return;
  if (kind === 'single') setLayer(!state.ha);
  if (kind === 'hold') setHost(state.host === 1 ? 2 : 1);
}

function setLayer(ha) {
  state.ha = ha;
  root.classList.toggle('ha-layer', ha);
  pad?.setLayer(ha);
  renderPanel();
  wake();
}
function setHost(n) {
  state.host = n;
  $('#host-row').dataset.host = n;
}

function renderPanel(fired) {
  $('#l-desk').setAttribute('aria-pressed', !state.ha);
  $('#l-ha').setAttribute('aria-pressed', state.ha);
  $('#led-text').textContent = state.ha ? 'Status LED off' : 'Status LED on';
  keyButtons.forEach((b, i) => {
    b.lastChild.textContent = !state.ha ? KEYS[i].name : i ? `HA key ${i}` : 'Desktop';
    b.setAttribute('aria-pressed', i === state.selected);
  });
  $('#slots').replaceChildren(...TRIGGERS.map((t) => {
    const row = document.createElement('div'), name = document.createElement('span'), what = document.createElement('span');
    const action = describe(state.selected, t, state.ha);
    name.textContent = TRIGGER_NAMES[t];
    what.textContent = action || 'Free';
    row.className = `${action ? '' : 'empty'} ${t === fired ? 'fired' : ''}`;
    row.append(name, what);
    return row;
  }));
}

$('#l-desk').addEventListener('click', () => setLayer(false));
$('#l-ha').addEventListener('click', () => setLayer(true));
$('#host-btn').addEventListener('click', () => { flash(0); setHost(state.host === 1 ? 2 : 1); });
addEventListener('pointerup', (e) => keyUp(`p${e.pointerId}`));
addEventListener('pointercancel', (e) => keyUp(`p${e.pointerId}`, true));
addEventListener('blur', () => [...held.keys()].forEach((s) => keyUp(s, true)));
const isTextField = (el) => el instanceof Element && el.closest('input, textarea, select, [contenteditable]');
addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || isTextField(e.target)) return;
  const i = KEYS.findIndex((k) => k.letter === e.key.toUpperCase());
  if (i >= 0) keyDown(i, e.code);
});
addEventListener('keyup', (e) => {
  if (isTextField(e.target)) return;
  keyUp(e.code);
});
renderPanel();

const hwUI = setupHardwareUI({
  onPhysicalButton({ buttonIndex, trigger: kind }) {
    pulsePhysicalKey(buttonIndex, kind);
    trigger(buttonIndex, kind, { fromHardware: true });
  },
  onLayerSync(ha) {
    if (state.ha !== ha) setLayer(ha);
  },
  onHostSync(host) {
    if (host === 1 || host === 2) setHost(host);
  },
  onJumpToPad() {
    $('#try')?.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth' });
  },
});

$('#nav-hw-btn')?.addEventListener('click', () => hwUI?.open('tester'));
$('#build-flash-btn')?.addEventListener('click', () => hwUI?.open('flasher'));
$('#dl-hw-btn')?.addEventListener('click', () => hwUI?.open('flasher'));

/* ---------- where the pad sits in each section ---------- */

// x, y: centre in viewport fractions. w: pad width as a fraction of the viewport width, limited
// by h, its largest width as a fraction of the viewport height. a: opacity.
const POSES = {
  wide: {
    hero: { x: 0.5, y: 0.55, w: 0.46, h: 0.74, yaw: -14, tilt: 46, ex: 0, a: 1 },
    try: { x: 0.71, y: 0.52, w: 0.42, h: 0.85, yaw: -20, tilt: 50, ex: 0, a: 1 },
    inside: { x: 0.72, y: 0.62, w: 0.3, h: 0.55, yaw: -26, tilt: 36, ex: 1, a: 1 },
    keymap: { x: 0.25, y: 0.52, w: 0.36, h: 0.75, yaw: 12, tilt: 52, ex: 0, a: 1 },
    hosts: { x: 0.5, y: 0.69, w: 0.29, h: 0.6, yaw: -10, tilt: 54, ex: 0, a: 1 },
    follow: { x: 0.71, y: 0.52, w: 0.42, h: 0.85, yaw: -24, tilt: 34, ex: 0, a: 1 },
  },
  // On phones the pad sits in the section's .slot, which sets its place and width.
  narrow: {
    hero: { yaw: -14, tilt: 50 },
    try: { yaw: -18, tilt: 50 },
    inside: { yaw: -26, tilt: 36 },
    hosts: { yaw: -10, tilt: 54 },
    follow: { yaw: -24, tilt: 36 },
  },
};
const canvas = $('#pad'), wires = $('#wires');
const stages = [...document.querySelectorAll('[data-pose]')];
const solid = $('.solid');
const still = $('#still');
// Pinned content per section. It eases into and out of the pin instead of stopping dead.
const pins = stages.map((s) => ({ el: s, items: [...s.querySelector('.pin').children].filter((c) => !c.matches('.fallback')), key: '', o: 1 }));
let slots = [], pageEnd = 0;
let drawn = ''; // the pose in the last drawn frame
let tops = [], heights = [], solidTop = 0, solidHeight = 0, vw = 1, vh = 1;

const mix = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

function measure() {
  vw = document.documentElement.clientWidth;
  // This fixed box keeps its size while a phone's address bar slides away.
  vh = wires.clientHeight || innerHeight;
  tops = stages.map((s) => s.getBoundingClientRect().top + scrollY);
  heights = stages.map((s) => s.offsetHeight);
  solidTop = solid.getBoundingClientRect().top + scrollY;
  solidHeight = solid.offsetHeight;
  if (narrow.matches) {
    slots = stages.flatMap((s) => {
      const el = s.querySelector('.slot');
      if (!el) return [];
      const box = el.getBoundingClientRect();
      return [{ name: s.dataset.pose, x: box.left + box.width / 2, centre: box.top + scrollY + box.height / 2, w: box.width, h: box.height }];
    });
    pageEnd = document.querySelector('footer').getBoundingClientRect().bottom + scrollY;
    canvas.style.height = `${vh}px`;
  } else {
    canvas.style.height = canvas.style.top = '';
  }
  drawn = '';
  pad?.resize(vw, vh);
  wake();
}

function poseAt(y) {
  const set = POSES.wide;
  let p = set[stages[0].dataset.pose];
  for (let i = 1; i < stages.length; i++) {
    let t = smooth((y - (tops[i] - vh * 0.85)) / (vh * 0.75));
    if (calm.matches) t = Math.round(t);
    if (t <= 0) break;
    const q = set[stages[i].dataset.pose], r = {};
    for (const k in q) r[k] = mix(p[k], q[k], t);
    p = r;
  }
  return p;
}

// Phones: the canvas is part of the page and scrolls with it, so the pad never covers text.
// It moves to the slot nearest the middle of the screen, and is faded out while it changes slot.
function slotPose(y) {
  const middle = y + vh / 2, far = (s) => Math.abs(s.centre - middle);
  const [s, next] = [...slots].sort((a, b) => far(a) - far(b));
  const top = Math.max(0, Math.min(s.centre - vh / 2, pageEnd - vh));
  const arrived = calm.matches ? 1 : smooth((0.95 - (s.centre - y) / vh) / 0.4);
  return {
    ...POSES.narrow[s.name],
    x: s.x / vw, y: (s.centre - top) / vh, w: s.w / vw, h: 9,
    ex: s.name === 'inside' ? arrived : 0,
    a: Math.min(1, (far(next) - far(s)) / (vh * 0.2)),
    top,
    seen: s.centre + s.h > y && s.centre - s.h < y + vh,
  };
}

function easePins(y) {
  const on = !narrow.matches && !calm.matches && !root.classList.contains('no-3d');
  pins.forEach((p, i) => {
    let shift = 0, o = 1;
    if (on) {
      const before = Math.min(1, Math.max(0, (tops[i] - y) / vh));
      const after = i === pins.length - 1 ? 0 : Math.min(1, Math.max(0, (y - (tops[i] + heights[i] - vh)) / vh));
      // Squared distance: the speed is zero exactly where the pin starts and ends.
      shift = (before * before - before + after - after * after) * vh;
      o = 1 - smooth((Math.max(before, after) - 0.1) / 0.38);
    }
    p.o = o;
    const key = `${shift.toFixed(1)} ${o.toFixed(3)}`;
    if (key === p.key) return;
    p.key = key;
    for (const el of p.items) {
      el.style.transform = shift ? `translate3d(0, ${shift.toFixed(1)}px, 0)` : '';
      el.style.opacity = o < 1 ? o.toFixed(3) : '';
      el.style.pointerEvents = o < 0.5 ? 'none' : '';
    }
  });
}

// Until the 3D view is ready, the still image takes the same path through the page.
function moveStill(p) {
  const w = Math.min(p.w, p.h * vh / vw) * vw;
  const base = still.offsetWidth / STILL;
  still.style.transform = `translate(-50%, -50%) translate(${(p.x * vw).toFixed(1)}px, ${(p.y * vh).toFixed(1)}px) scale(${(w / base).toFixed(4)})`;
  still.style.opacity = p.a;
}

const parts = [...document.querySelectorAll('[data-anchor]')].map((el) => {
  const NS = 'http://www.w3.org/2000/svg';
  const path = wires.appendChild(document.createElementNS(NS, 'path'));
  const dot = wires.appendChild(document.createElementNS(NS, 'circle'));
  dot.setAttribute('r', 4);
  return { el: el.querySelector('strong'), name: el.dataset.anchor, path, dot };
});

function drawWires(ex, fade) {
  const show = !narrow.matches && ex > 0.9;
  wires.style.opacity = show ? (ex - 0.9) * 10 * fade : 0;
  if (!show) return;
  const column = $('#inside .col').getBoundingClientRect().right;
  for (const p of parts) {
    const box = p.el.getBoundingClientRect(), y = box.top + box.height / 2;
    const range = document.createRange();
    range.selectNodeContents(p.el);
    const from = range.getBoundingClientRect().right + 14;
    const [ax, ay] = pad.anchor(p.name);
    p.path.setAttribute('d', `M${from} ${y}H${column + 10}L${ax} ${ay}`);
    p.dot.setAttribute('cx', ax);
    p.dot.setAttribute('cy', ay);
  }
}

/* ---------- frame loop: runs only while something moves ---------- */

// Turns the steps of a mouse wheel into one continuous glide. Touch keeps the native scroll.
const lenis = new Lenis({ lerp: 0.11, anchors: true });
lenis.on('virtual-scroll', wake);
addEventListener('click', (e) => { if (e.target.closest?.('a[href^="#"]')) wake(); });

const STILL = 1.5; // the still is this many pad widths wide
const REVEAL = 0.45; // seconds
const insidePin = pins.find((p) => p.el.id === 'inside');
let glide = null; // scroll position the pad follows, a touch behind the page
let shown = 0; // 0 to 1, fade from the still to the 3D view
let slow = 0, frames = 0;

const aim = { x: 0, y: 0 }, look = { x: 0, y: 0 };
let running = false, last = 0;

function wake() {
  if (running) return;
  running = true;
  last = performance.now();
  lenis.time = last; // the loop sleeps between scrolls
  slow = frames = 0;
  requestAnimationFrame(frame);
}

function frame(now) {
  const raw = Math.max(0, now - last), dt = Math.min(0.05, raw / 1000);
  last = now;
  lenis.raf(now);
  let busy = Boolean(lenis.isScrolling);
  const y = scrollY;
  if (glide === null || calm.matches || Math.abs(y - glide) > vh * 3) glide = y;
  glide += (y - glide) * (1 - Math.exp(-dt * 14));
  if (Math.abs(y - glide) > 0.3) busy = true; else glide = y;
  easePins(y);
  if (held.size) {
    $('#m-fill').style.transform = `scaleX(${Math.min(1, (now - pressStart) / (HOLD_MS / 0.9))})`;
    busy = true;
  }
  const phone = narrow.matches;
  if (!pad && !phone && !root.classList.contains('no-3d')) moveStill(poseAt(glide));
  if (pad) {
    // The solid part of the page covers the canvas completely.
    const slot = phone && slotPose(y);
    const covered = phone ? !slot.seen : y >= solidTop && y + vh <= solidTop + solidHeight;
    if (!covered) {
      for (const k of ['x', 'y']) {
        look[k] += (aim[k] - look[k]) * (1 - Math.exp(-dt * 6));
        if (Math.abs(aim[k] - look[k]) > 0.002) busy = true;
      }
      const p = slot || { ...poseAt(glide) };
      p.w = Math.min(p.w, p.h * vh / vw);
      p.yaw += look.x * 7;
      p.tilt += look.y * 5;
      pad.pose(p);
      const moving = pad.step(dt);
      if (moving) busy = true;
      if (phone) canvas.style.top = `${p.top}px`;
      if (shown < 1) {
        shown = calm.matches ? 1 : Math.min(1, shown + dt / REVEAL);
        busy = true;
        if (shown === 1) root.classList.add('is-3d');
      }
      canvas.style.opacity = p.a * smooth(shown);
      pad.active = p.a > 0.5;
      drawWires(p.ex, insidePin.o);
      // A phone scrolls the canvas itself, so most scroll frames need no new drawing.
      const key = `${p.w} ${p.x} ${p.y} ${p.yaw} ${p.tilt} ${p.ex} ${state.ha} ${moving}`;
      const draw = p.a > 0.005 && (moving || shown < 1 || key !== drawn);
      if (draw) { pad.render(); drawn = key; }
      // Judge speed only on frames that follow each other, once the view has settled.
      if (draw && shown === 1 && raw < 250) {
        slow += raw;
        if (++frames === 30) {
          if (slow / frames > 22) { pad.lower(); drawn = ''; busy = true; }
          slow = frames = 0;
        }
      }
    } else {
      pad.active = false;
      wires.style.opacity = 0;
    }
  }
  if (busy) requestAnimationFrame(frame); else running = false;
}

addEventListener('scroll', wake, { passive: true });
narrow.addEventListener('change', measure);
measure();
setupVideo($('#player'));
addEventListener('resize', measure);
new ResizeObserver(measure).observe(document.body);

/* ---------- 3D pad ---------- */

// Links, buttons and the solid part of the page keep their own clicks.
const blocked = (el) => !(el instanceof Element) || el.closest('a, button, video, header, .app, .solid, footer, .hw-dock, .hw-drawer');

const pickAt = (e) => pad.pick(e.clientX, e.clientY - canvas.getBoundingClientRect().top);

function hover(e) {
  if (e.pointerType !== 'mouse') return;
  if (!calm.matches) {
    aim.x = (e.clientX / vw) * 2 - 1;
    aim.y = (e.clientY / vh) * 2 - 1;
  }
  const i = pad.active && !blocked(e.target) ? pickAt(e) : -1;
  pad.keys.forEach((k, n) => { k.hover = n === i ? 1 : 0; });
  root.classList.toggle('on-key', i >= 0);
  wake();
}

async function start3d() {
  const { createPad } = await import('./pad.js');
  const made = await createPad(canvas, { mobile: narrow.matches });
  pad = made;
  pad.setLayer(state.ha);
  measure();
  addEventListener('pointermove', hover, { passive: true });
  addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !pad.active || blocked(e.target)) return;
    const i = pickAt(e);
    if (i < 0) return;
    if (e.pointerType === 'mouse') e.preventDefault();
    keyDown(i, `p${e.pointerId}`);
  });
  // A long press on a key is a hold, not a request for the browser's menu.
  addEventListener('contextmenu', (e) => { if (held.size) e.preventDefault(); });
  if (!calm.matches && scrollY < 50) KEYS.forEach((_, i) => setTimeout(() => flash(i), 350 + i * 90));
}
start3d().catch((err) => {
  console.warn('3D view is not available:', err);
  root.classList.add('no-3d');
  measure();
});

/* ---------- direct links to the latest release ---------- */

fetch('https://api.github.com/repos/SamVivan1/octopad-rs/releases/latest')
  .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
  .then((rel) => {
    document.querySelectorAll('[data-asset]').forEach((a) => {
      const file = rel.assets.find((f) => f.name.endsWith(a.dataset.asset));
      if (file) a.href = file.browser_download_url;
    });
    $('#version').textContent = `Version ${rel.tag_name.replace(/^v/, '')}. Free and open source, MIT licensed.`;
  })
  .catch(() => {}); // the links already point at the releases page
