// The OctoPad in 3D: same keycaps, switches, board, materials and lights as the videos.
// The case shell is modelled here from scratch. The printed case is a design by 3Z3D whose
// licence does not allow sharing the files, so no STL of it may ever be added to this repo.
import * as THREE from 'three';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

// The video was made with an older three.js that used hex colours as they are. Match it.
THREE.ColorManagement.enabled = false;

const FOV = 22;
const DIST = 300;
const VIEW_H = 2 * DIST * Math.tan((FOV / 2) * Math.PI / 180); // mm visible vertically
const PAD_W = 84; // mm
const THETA = 18.6 * Math.PI / 180;
const LETTERS = 'CODEBASH';
const GREEN = new THREE.Color('#4ade80');
const VIOLET = new THREE.Color('#8b7bff');

function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function roundedRect(w, h, r, seg) {
  const pts = [];
  const cx = [w / 2 - r, r - w / 2, r - w / 2, w / 2 - r];
  const cy = [h / 2 - r, h / 2 - r, r - h / 2, r - h / 2];
  for (let c = 0; c < 4; c++) {
    for (let i = 0; i <= seg; i++) {
      const a = (c * 90 + (i / seg) * 90) * Math.PI / 180;
      pts.push([cx[c] + Math.cos(a) * r, cy[c] + Math.sin(a) * r]);
    }
  }
  return pts;
}

// Joins a stack of equally sized point rings into a surface.
function stitch(rings, idx) {
  const n = rings[0].length;
  for (let l = 0; l < rings.length - 1; l++) {
    for (let i = 0; i < n; i++) {
      const a = l * n + i, b = l * n + (i + 1) % n, c = a + n, d = b + n;
      idx.push(a, b, d, a, d, c);
    }
  }
}

function keycapGeometry() {
  const BW = 17.3, TW = 13.4, TH = 13.9, HT = 7.6;
  const topZ = (x, y) => {
    const xn = x / (TW / 2), yn = y / (TH / 2);
    return HT + 0.8 * xn - 0.75 * (1 - 0.55 * xn * xn - 0.45 * yn * yn) * 0.9;
  };
  const layers = [
    [BW, BW, 2.0, 0, 0], [BW - 0.7, BW - 0.7, 2.1, 1.2, -0.05], [BW - 1.5, BW - 1.5, 2.3, 3.2, -0.12],
    [TW + 1, TH + 1, 2.7, HT - 1.7, -0.35], [TW + 0.25, TH + 0.25, 2.85, HT - 0.45, -0.43], [TW, TH, 2.9, null, -0.45],
  ];
  const rings = layers.map(([w, h, r, z, ox]) =>
    roundedRect(w, h, r, 7).map(([x, y]) => [x + ox, y, z === null ? topZ(x + ox, y) : z]));
  const outer = rings[rings.length - 1];
  for (let s = 1; s <= 6; s++) {
    const k = 1 - s / 6.0001;
    rings.push(outer.map(([x, y]) => {
      const px = (x + 0.45) * k - 0.45, py = y * k;
      return [px, py, topZ(px, py)];
    }));
  }
  const idx = [];
  stitch(rings, idx);
  const pos = rings.flat(2);
  const uv = [];
  for (let i = 0; i < pos.length; i += 3) uv.push(pos[i] * 0.16 + pos[i + 2] * 0.05, pos[i + 1] * 0.16);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return { geo, topZ };
}

// Wedge shell: a rounded rectangle lofted from the desk up to a sloped rim, then down inside.
// Each entry: front edge (x, z), back edge (x, z), width, corner radius.
function shellGeometry() {
  const profile = [
    [133.5, 0, 171.5, 0, 84, 6], [129, 8.2, 171.5, 17, 84, 6.3], [126.4, 14.5, 171.5, 24, 84, 6.5],
    [124.7, 20, 168.4, 34.3, 84, 6.5], [125, 20.4, 168, 34.6, 83.4, 6.3],
    [127.3, 21.2, 165.6, 33.8, 78.6, 4.4], [127.8, 20.6, 165.8, 33, 78, 4.2],
    [130.4, 12, 168, 16, 78, 4], [135.5, 2.6, 168, 2.6, 78, 4],
  ];
  const rings = profile.map(([xf, zf, xb, zb, w, r]) =>
    roundedRect(xb - xf, w, r, 10).map(([x, y]) => {
      const u = x / (xb - xf) + 0.5;
      return [xf + (xb - xf) * u, 128 + y, zf + (zb - zf) * u];
    }));
  const collapse = (ring) => {
    const c = ring.reduce((s, p) => s.map((v, i) => v + p[i] / ring.length), [0, 0, 0]);
    return ring.map(() => c);
  };
  rings.unshift(collapse(rings[0]));
  rings.push(collapse(rings[rings.length - 1]));
  const idx = [];
  stitch(rings, idx);
  let geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(rings.flat(2), 3));
  geo.setIndex(idx);
  geo = toCreasedNormals(geo, 0.5);
  boxUV(geo, 0.25);
  return geo;
}

function plateGeometry(kx, ky) {
  const path = (P, w, h, r, ox = 0, oy = 0) => {
    const p = new P();
    roundedRect(w, h, r, 6).forEach(([x, y], i) => (i ? p.lineTo(x + ox, y + oy) : p.moveTo(x + ox, y + oy)));
    p.closePath();
    return p;
  };
  const shape = path(THREE.Shape, 38.6, 77.2, 4);
  for (const x of kx) for (const y of ky) shape.holes.push(path(THREE.Path, 14, 14, 0.4, x, y));
  let geo = new THREE.ExtrudeGeometry(shape, { depth: 3, bevelEnabled: false });
  geo.deleteAttribute('uv');
  geo = toCreasedNormals(geo, 0.6);
  boxUV(geo, 0.25);
  return geo;
}

function boxUV(geo, k) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), nz = Math.abs(n.getZ(i));
    const flat = nz >= nx && nz >= ny;
    uv[i * 2] = (flat || ny > nx ? p.getX(i) : p.getY(i)) * k;
    uv[i * 2 + 1] = (flat ? p.getY(i) : p.getZ(i)) * k;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

function letterTexture(ch, blur) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  x.font = '800 92px Geist, "Segoe UI", sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillStyle = '#fff';
  if (blur) x.filter = 'blur(7px)';
  x.fillText(ch, 64, 70);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function bumpTexture(kind, rnd) {
  const S = 256, c = document.createElement('canvas');
  c.width = c.height = S;
  const x = c.getContext('2d'), im = x.createImageData(S, S);
  for (let j = 0; j < S; j++) {
    for (let i = 0; i < S; i++) {
      const v = kind === 'print'
        ? 128 + 38 * Math.sin((j / S) * Math.PI * 40) + (rnd() - 0.5) * 34 + 10 * Math.sin(i * 0.11 + j * 0.02)
        : 128 + (rnd() - 0.5) * 120;
      const k = (j * S + i) * 4;
      im.data[k] = im.data[k + 1] = im.data[k + 2] = v;
      im.data[k + 3] = 255;
    }
  }
  x.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d'), g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.5, 'rgba(255,255,255,.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

function environment(renderer) {
  const s = new THREE.Scene();
  s.background = new THREE.Color(0x06070a);
  const box = (px, py, pz, w, h, v, col) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(v), side: THREE.DoubleSide }));
    m.position.set(px, py, pz);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  box(-7, 9, 6, 9, 6, 3.2, '#fff2e4');
  box(10, 3, 3, 2.5, 11, 2.2, '#b9b0ff');
  box(0, 5, -10, 14, 2.4, 3.2, '#ffffff');
  box(0, -8, 4, 14, 3, 0.7, '#86ffbf');
  box(6, 8, 6, 5, 3, 1.6, '#ffe8d0');
  const p = new THREE.PMREMGenerator(renderer);
  const t = p.fromScene(s, 0.04).texture;
  p.dispose();
  return t;
}

// Lets the browser paint and scroll between the heavy steps.
const rest = () => (globalThis.scheduler?.yield ? scheduler.yield() : new Promise((r) => setTimeout(r)));

export async function createPad(canvas, { mobile = false } = {}) {
  const rnd = random(1337);
  const swLoad = new STLLoader().loadAsync(`${import.meta.env.BASE_URL}models/switch.stl`);
  const fontLoad = document.fonts.load('800 92px Geist').catch(() => {});
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.9;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  await rest();
  scene.environment = environment(renderer);
  await rest();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 50, 2000);
  camera.position.z = DIST;

  // Intensities are the video's values times PI (three.js switched to physical units in r155).
  scene.add(new THREE.HemisphereLight(0xdfe4ff, 0x14121f, 0.25 * Math.PI));
  const sun = (color, power, x, y, z) => {
    const l = new THREE.DirectionalLight(color, power * Math.PI);
    l.position.set(x, y, z);
    scene.add(l);
    return l;
  };
  const key = sun(0xfff1e6, 1.5, -110, 230, 180);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(mobile ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -110, right: 110, top: 110, bottom: -110, near: 20, far: 700 });
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.6;
  key.shadow.radius = 4;
  sun(0x9aa6ff, 1.1, 170, 80, -150);
  sun(0xffe6d2, 0.35, 60, -40, 200);

  const tilt = new THREE.Group(), yaw = new THREE.Group(), basis = new THREE.Group(), model = new THREE.Group();
  scene.add(tilt);
  tilt.add(yaw);
  yaw.add(basis);
  basis.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(
    new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0)));
  basis.add(model);
  model.position.set(-148.1, -128, -17.25);

  const printMat = new THREE.MeshPhysicalMaterial({
    color: 0x020203, roughness: 0.55, specularIntensity: 0.22, clearcoat: 0.03, clearcoatRoughness: 0.5, envMapIntensity: 0.3,
    bumpMap: bumpTexture('print', rnd), bumpScale: 0.3, side: THREE.DoubleSide,
  });
  const solid = (geo, mat, parent, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const std = (color, roughness, metalness) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const body = solid(shellGeometry(), printMat, model);

  // USB-C opening on the back wall.
  const port = (w, h, depth, mat, x) => {
    const s = new THREE.Shape(roundedRect(w, h, h / 2 - 0.05, 6).map(([a, b]) => new THREE.Vector2(a, b)));
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
    g.applyMatrix4(new THREE.Matrix4().makeBasis(
      new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)));
    return solid(g, mat, model, x, 128, 7);
  };
  port(12.5, 6.6, 0.15, std(0x050507, 0.9, 0), 171.45);
  port(8.9, 3.3, 0.2, std(0xaeb2ba, 0.3, 0.9), 171.5);
  port(7.6, 1.9, 0.25, std(0x050507, 0.9, 0), 171.55);

  const kx = [9.05, -9.1], ky = [27.65, 9.25, -9.25, -27.65];
  const frame = new THREE.Group(), face = new THREE.Group(), board = new THREE.Group();
  frame.position.set(148, 128, 26.1);
  frame.rotation.y = -THETA;
  model.add(frame);
  frame.add(face, board);
  const plate = solid(plateGeometry(kx, ky), printMat, face, 0, 0, -7);

  board.position.set(-1, 0, -17);
  solid(new THREE.BoxGeometry(22.5, 18, 1.4), std(0x0c1220, 0.45, 0.1), board);
  solid(new THREE.BoxGeometry(8.4, 8.9, 3.3), std(0xc9ccd3, 0.28, 0.9), board, 11.2, 0, 2.3);
  solid(new THREE.BoxGeometry(13, 16, 2.2), std(0xaeb2ba, 0.3, 0.85), board, -3, 0, 1.8);
  for (const s of [-1, 1]) {
    for (let q = 0; q < 8; q++) solid(new THREE.BoxGeometry(1.1, 0.9, 0.2), std(0xd9b26a, 0.3, 1), board, -9.2 + q * 2.54, s * 8.2, 0.75);
  }
  const led = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.8, 0.5), new THREE.MeshBasicMaterial({ color: GREEN }));
  led.position.set(6.5, 5.5, 0.95);
  board.add(led);

  const floorGlow = new THREE.Mesh(new THREE.PlaneGeometry(120, 160), new THREE.MeshBasicMaterial({
    map: glowTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0,
  }));
  floorGlow.position.set(148, 128, -0.6);
  model.add(floorGlow);

  const swGeo = await swLoad;
  swGeo.scale(1000, 1000, 1000).rotateX(Math.PI / 2).translate(0, -1.03, 0);
  // The blue stem travels with its keycap, so it is split from the housing.
  const all = swGeo.attributes.position.array, stemTris = [], housingTris = [];
  for (let i = 0; i < all.length; i += 9) {
    const top = Math.max(all[i + 2], all[i + 5], all[i + 8]);
    (top > 6.7 ? stemTris : housingTris).push(...all.subarray(i, i + 9));
  }
  const fromTris = (tris) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(tris, 3));
    g.computeVertexNormals();
    return g;
  };
  const stemGeo = fromTris(stemTris), housingGeo = fromTris(housingTris);

  await fontLoad;
  await rest();
  const capShape = keycapGeometry();
  const grain = bumpTexture('grain', rnd);
  const glowLight = new THREE.PointLight(GREEN, 0, 60, 1.6);
  face.add(glowLight);

  const keys = [];
  for (const [i, letter] of [...LETTERS].entries()) {
    await rest();
    const group = new THREE.Group();
    group.position.set(kx[i < 4 ? 0 : 1], ky[i % 4], 0);
    face.add(group);
    const sw = solid(housingGeo, new THREE.MeshPhysicalMaterial({
      color: 0xdbe8f5, roughness: 0.22, transparent: true, opacity: 0.9, emissive: 0x000000, clearcoat: 0.8,
    }), group, 0, 0, 0.1);
    sw.receiveShadow = false;
    const stem = solid(stemGeo, new THREE.MeshPhysicalMaterial({ color: 0x144dff, roughness: 0.22, clearcoat: 0.8 }), sw);
    const cap = new THREE.Group();
    group.add(cap);
    const capMesh = solid(capShape.geo, new THREE.MeshPhysicalMaterial({
      color: 0xc9c5bc, roughness: 0.62, clearcoat: 0.04, sheen: 0.5, sheenRoughness: 0.5, sheenColor: 0xffffff,
      envMapIntensity: 0.6, bumpMap: grain, bumpScale: 0.35, side: THREE.DoubleSide,
    }), cap);
    capMesh.userData.key = i;
    const decal = (size, blur, z, opts) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size),
        new THREE.MeshBasicMaterial({ map: letterTexture(letter, blur), transparent: true, depthWrite: false, ...opts }));
      m.position.set(-0.45, 0, capShape.topZ(-0.45, 0) + z);
      m.rotation.y = -Math.atan(0.8 / 6.7);
      m.rotation.z = -Math.PI / 2;
      cap.add(m);
      return m.material;
    };
    keys.push({
      group, cap, sw, stem, capMesh,
      letter: decal(7, false, 0.04, { color: 0x7b8294 }),
      halo: decal(10, true, 0.09, { blending: THREE.AdditiveBlending, opacity: 0 }),
      down: 0, target: 0, glow: 0, hover: 0, color: GREEN,
    });
  }

  const caps = keys.map((k) => k.capMesh);
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), tmp = new THREE.Color(), v3 = new THREE.Vector3();
  let width = 1, height = 1, quality = 1;
  const maxRatio = Math.min(window.devicePixelRatio || 1, mobile ? 1.75 : 2);

  // Anchor points for the labels of the exploded view.
  const anchors = { caps: keys[4].cap, switches: keys[4].sw, plate, board, body };
  const offsets = { caps: [-2, 7.6, 4], switches: [-6, 7, 3], plate: [-17, 38.6, 1.5], board: [-11, 6, 0], body: [130, 158, 6] };

  await rest();
  await renderer.compileAsync(scene, camera); // no freeze on the first frame
  scene.traverse((o) => { if (o.material?.map) renderer.initTexture(o.material.map); });

  return {
    keys,
    // Fewer pixels for a graphics chip that cannot keep up. Returns false at the lowest step.
    lower() {
      if (maxRatio * quality <= 0.8) return false;
      quality *= 0.8;
      renderer.setPixelRatio(maxRatio * quality);
      return true;
    },
    resize(w, h) {
      if (w === width && h === height) return;
      width = w;
      height = h;
      renderer.setPixelRatio(maxRatio * quality);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
    // x, y: centre of the pad in viewport fractions. w: pad width as a fraction of the viewport width.
    pose(p) {
      const viewW = VIEW_H * camera.aspect;
      tilt.position.set((p.x - 0.5) * viewW, (0.5 - p.y) * VIEW_H, 0);
      tilt.scale.setScalar((p.w * viewW) / PAD_W);
      tilt.rotation.x = p.tilt * Math.PI / 180;
      yaw.rotation.y = p.yaw * Math.PI / 180;
      face.position.z = p.ex * 20;
      board.position.z = -17 + p.ex * 3;
      for (const k of keys) {
        k.cap.position.z = 6.2 - k.down * 3.4 + p.ex * 32;
        k.sw.position.z = 0.1 + p.ex * 12;
        k.stem.position.z = -k.down * 3.4;
      }
      floorGlow.userData.fade = 1 - p.ex;
    },
    // Advances key travel and light. Returns true while something is still moving.
    step(dt) {
      let total = 0, busy = false, hot = null;
      for (const k of keys) {
        k.down += (k.target - k.down) * (1 - Math.exp(-dt * (k.target > k.down ? 45 : 18)));
        const lit = Math.max(k.target, k.hover * 0.35);
        k.glow += (lit - k.glow) * (1 - Math.exp(-dt * (lit > k.glow ? 30 : 5)));
        if (Math.abs(k.target - k.down) > 0.002 || Math.abs(lit - k.glow) > 0.002) busy = true;
        total += k.glow;
        if (!hot || k.glow > hot.glow) hot = k;
        tmp.copy(k.color).multiplyScalar(k.glow);
        k.capMesh.material.emissive.copy(tmp).multiplyScalar(0.08);
        k.sw.material.emissive.copy(tmp).multiplyScalar(0.5);
        k.letter.color.set(0x7b8294).lerp(k.color, k.glow).multiplyScalar(1 - k.glow * 0.25);
        k.halo.color.copy(k.color);
        k.halo.opacity = k.glow * 0.22;
      }
      glowLight.position.set(hot.group.position.x, hot.group.position.y, 2);
      glowLight.color.copy(hot.color);
      glowLight.intensity = hot.glow * 260;
      floorGlow.material.color.copy(hot.color);
      floorGlow.material.opacity = Math.min(0.6, total * 0.3) * (floorGlow.userData.fade ?? 1);
      return busy;
    },
    setLayer(ha) {
      for (const k of keys) k.color = ha ? VIOLET : GREEN;
      led.material.color.set(ha ? 0x1b1f2a : GREEN);
    },
    pick(px, py) {
      ndc.set((px / width) * 2 - 1, 1 - (py / height) * 2);
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects(caps, false)[0];
      return hit ? hit.object.userData.key : -1;
    },
    anchor(name) {
      v3.fromArray(offsets[name]);
      anchors[name].localToWorld(v3).project(camera);
      return [(v3.x + 1) / 2 * width, (1 - v3.y) / 2 * height];
    },
    render: () => renderer.render(scene, camera),
  };
}
