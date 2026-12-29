// Pure protocol helpers for OctoPad WebSerial communication and firmware inspection.
// Zero DOM dependencies so it can be unit-tested directly with Node.

export const ESPRESSIF_VID = 0x303a;
export const BAUD_RATE = 115200;
export const PING_INTERVAL_MS = 4000;
export const MAX_NAME_LEN = 24;
export const TIMING_BOUNDS = {
  debounce: [0, 200],
  click: [50, 2000],
  hold: [100, 3000],
};

const BUTTON_RE = /^\[(DESKTOP|HA)\]\s+Button\s+([1-8])\s*->\s*(SINGLE|DOUBLE|HOLD)(.*)$/i;
const INFO_KEY_RE = /^(mode|link|host|hosts|proto|app|hid|actions|debounce|click|hold|version|caps|capson)=(.*)$/;

export function createLineSplitter(onLine) {
  let buf = '';
  return {
    push(chunk) {
      if (!chunk) return;
      buf += chunk.replace(/\0/g, '');
      let idx = buf.indexOf('\n');
      while (idx >= 0) {
        const line = buf.slice(0, idx).replace(/\r/g, '').trim();
        buf = buf.slice(idx + 1);
        if (line.length > 0) onLine(line);
        idx = buf.indexOf('\n');
      }
      if (buf.length > 1024) buf = '';
    },
    reset() {
      buf = '';
    },
  };
}

function parseInfoPayload(payload) {
  const info = {
    name: '',
    mode: '',
    link: '',
    host: 1,
    hosts: 2,
    proto: 1,
    app: false,
    hid: false,
    actions: 0,
    debounce: 25,
    click: 250,
    hold: 450,
    version: '',
    caps: [],
    capson: [],
  };

  let rest = payload;
  if (rest.startsWith('name=')) {
    const modeIdx = rest.indexOf(',mode=');
    if (modeIdx >= 0) {
      info.name = rest.slice(5, modeIdx);
      rest = rest.slice(modeIdx + 1);
    } else {
      info.name = rest.slice(5);
      return info;
    }
  }

  for (const part of rest.split(',')) {
    const m = part.match(INFO_KEY_RE);
    if (!m) continue;
    const [, key, value] = m;
    switch (key) {
      case 'mode':
      case 'link':
      case 'version':
        info[key] = value;
        break;
      case 'host':
      case 'hosts':
      case 'proto':
      case 'actions':
      case 'debounce':
      case 'click':
      case 'hold': {
        const num = Number.parseInt(value, 10);
        if (Number.isFinite(num)) info[key] = num;
        break;
      }
      case 'app':
      case 'hid':
        info[key] = value === '1';
        break;
      case 'caps':
      case 'capson':
        info[key] = value ? value.split('|').filter(Boolean) : [];
        break;
      default:
        break;
    }
  }

  return info;
}

export function parseLine(raw) {
  const line = String(raw ?? '').replace(/\0/g, '').trim();
  if (!line) return { type: 'empty', line: '' };

  if (line.startsWith('HELLO:OCTOPAD:')) {
    const body = line.slice('HELLO:OCTOPAD:'.length);
    const vIdx = body.lastIndexOf(':v');
    if (vIdx >= 0) {
      return {
        type: 'hello',
        name: body.slice(0, vIdx),
        version: body.slice(vIdx + 2),
        line,
      };
    }
    return { type: 'hello', name: body, version: '', line };
  }

  if (line.startsWith('INFO:')) {
    return { type: 'info', info: parseInfoPayload(line.slice(5)), line };
  }

  const btn = line.match(BUTTON_RE);
  if (btn) {
    const [, mode, num, trig, tail] = btn;
    return {
      type: 'button',
      ha: mode.toUpperCase() === 'HA',
      buttonIndex: Number.parseInt(num, 10) - 1,
      trigger: trig.toLowerCase(),
      byPad: /\(PAD\)/i.test(tail),
      line,
    };
  }

  const upper = line.toUpperCase();
  if (upper.startsWith('NAME:OK:')) {
    return { type: 'name_ok', name: line.slice(8), line };
  }
  if (upper.startsWith('NAME:ERR')) {
    return { type: 'name_err', reason: line.slice(9) || 'invalid', line };
  }
  if (upper.startsWith('TIMING:OK:')) {
    const parts = line.slice(10).split(',').map((s) => Number.parseInt(s, 10));
    if (parts.length === 3 && parts.every(Number.isFinite)) {
      return {
        type: 'timing_ok',
        debounce: parts[0],
        click: parts[1],
        hold: parts[2],
        line,
      };
    }
  }
  if (upper.startsWith('TIMING:ERR')) {
    return { type: 'timing_err', line };
  }
  if (upper === 'MODE: DESKTOP' || upper === 'MODE:DESKTOP') {
    return { type: 'mode_ok', ha: false, line };
  }
  if (upper === 'MODE: HOME ASSISTANT' || upper === 'MODE:HOME ASSISTANT' || upper === 'MODE:HA') {
    return { type: 'mode_ok', ha: true, line };
  }
  if (upper.startsWith('MODE:ERR')) {
    return { type: 'mode_err', line };
  }
  if (upper.startsWith('HOST:OK:')) {
    const host = Number.parseInt(line.slice(8), 10);
    if (Number.isFinite(host)) return { type: 'host_ok', host, line };
  }
  if (upper.startsWith('HOST:ERR')) {
    return { type: 'host_err', line };
  }
  if (upper === 'RESET:OK') {
    return { type: 'reset_ok', line };
  }
  if (upper === 'REBOOTING') {
    return { type: 'rebooting', line };
  }
  if (upper === 'SAVED') {
    return { type: 'saved', line };
  }
  if (upper.startsWith('ERR:')) {
    return { type: 'error', reason: line.slice(4), line };
  }

  return { type: 'raw', line };
}

export function validateName(raw) {
  const name = String(raw ?? '').trim();
  if (!name) return { ok: false, error: 'Name cannot be empty.' };
  if (/[\r\n\0]/.test(name)) return { ok: false, error: 'Name cannot contain line breaks.' };
  if (name.length > MAX_NAME_LEN) {
    return { ok: false, error: `Name must be ${MAX_NAME_LEN} characters or fewer.` };
  }
  return { ok: true, value: name };
}

export function validateTiming(debounceRaw, clickRaw, holdRaw) {
  const parse = (v, label, [min, max]) => {
    const str = String(v ?? '').trim();
    if (!/^-?\d+$/.test(str)) {
      return { error: `${label} must be a whole number (${min} to ${max} ms).` };
    }
    const n = Number.parseInt(str, 10);
    if (!Number.isFinite(n) || n < min || n > max) {
      return { error: `${label} must be between ${min} and ${max} ms.` };
    }
    return { value: n };
  };

  const d = parse(debounceRaw, 'Debounce', TIMING_BOUNDS.debounce);
  if (d.error) return { ok: false, error: d.error };
  const c = parse(clickRaw, 'Click timeout', TIMING_BOUNDS.click);
  if (c.error) return { ok: false, error: c.error };
  const h = parse(holdRaw, 'Hold timeout', TIMING_BOUNDS.hold);
  if (h.error) return { ok: false, error: h.error };

  return { ok: true, value: { debounce: d.value, click: c.value, hold: h.value } };
}

export function inspectFirmwareBinary(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length === 0) {
    return {
      kind: 'unknown',
      address: 0,
      valid: false,
      warning: 'Selected file is empty.',
    };
  }
  if (bytes.length > 0x10000 && bytes[0] === 0xe9 && bytes[0x10000] === 0xe9) {
    return { kind: 'merged', address: 0x0, valid: true, warning: '' };
  }
  if (bytes[0] === 0xe9) {
    return {
      kind: 'app',
      address: 0x10000,
      valid: true,
      warning:
        'App-only image detected. Flashing at 0x10000 works for updates, while a brand-new ESP32-C3 needs the full merged image at 0x0.',
    };
  }
  return {
    kind: 'unknown',
    address: 0,
    valid: false,
    warning: 'File does not start with an ESP32 image header (0xE9).',
  };
}

export function formatBytes(n) {
  if (!Number.isFinite(n) || n < 0) return '0 B';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export function toHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}
