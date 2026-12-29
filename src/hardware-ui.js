// Floating Hardware Dock and Drawer controller for Live Pad Tester and Web Flasher.
import { KEYS, TRIGGER_NAMES } from './keymap.js';
import {
  formatBytes,
  inspectFirmwareBinary,
  validateName,
  validateTiming,
} from './serial-protocol.js';
import { createPadSerial, isWebSerialSupported } from './webserial.js';
import {
  flashEsp32C3,
  loadBundledFirmware,
  loadBundledManifest,
} from './flasher.js';

const MAX_LOG_LINES = 40;
const MAX_FLASH_LOG_LINES = 120;

export function setupHardwareUI({
  onPhysicalButton,
  onLayerSync,
  onHostSync,
  onJumpToPad,
} = {}) {
  const root = document.querySelector('#hw-root');
  if (!root) return null;

  const supported = isWebSerialSupported();
  let isOpen = false;
  let activeTab = 'tester';
  let flashing = false;
  let flashPercent = 0;
  let connectedInfo = null;
  let padName = 'OctoPad';
  let bundledManifest = null;
  let localFile = null; // { name, bytes, info }
  let sourceMode = 'official';
  let logLines = [];
  let flashLogLines = [];

  root.innerHTML = `
    <button type="button" class="hw-dock" id="hw-dock" aria-expanded="false" aria-controls="hw-drawer">
      <i class="hw-dot" aria-hidden="true"></i>
      <span id="hw-dock-label">Connect / Flash Pad</span>
    </button>

    <aside class="hw-drawer" id="hw-drawer" role="dialog" aria-modal="false" aria-labelledby="hw-title" hidden data-lenis-prevent>
      <div class="hw-head">
        <div>
          <h2 id="hw-title">OctoPad Hardware</h2>
          <p class="hw-sub">WebSerial over USB. Nothing to install.</p>
        </div>
        <button type="button" class="hw-close" id="hw-close" aria-label="Close hardware panel">Close</button>
      </div>

      <div class="hw-tabs" role="tablist" aria-label="Hardware tools">
        <button type="button" role="tab" id="hw-tab-tester" aria-selected="true" aria-controls="hw-panel-tester">Live Tester</button>
        <button type="button" role="tab" id="hw-tab-flasher" aria-selected="false" aria-controls="hw-panel-flasher">Web Flasher</button>
      </div>

      <div class="hw-body" data-lenis-prevent>
        ${supported ? '' : `
          <div class="hw-banner hw-warn" role="alert">
            <strong>WebSerial is unavailable in this browser.</strong>
            <span>Use desktop Chrome, Edge, or Brave over HTTPS or localhost. For other browsers, see the <a href="./docs/#firmware">firmware guide</a>.</span>
          </div>
        `}

        <section id="hw-panel-tester" role="tabpanel" aria-labelledby="hw-tab-tester">
          <div class="hw-toolbar">
            <button type="button" class="btn small hw-primary" id="hw-connect-btn" ${supported ? '' : 'disabled'}>Connect via USB</button>
            <button type="button" class="btn small ghost" id="hw-refresh-btn" disabled>Refresh INFO</button>
            <button type="button" class="hw-link" id="hw-jump-pad">View 3D pad</button>
          </div>
          <label class="hw-check">
            <input type="checkbox" id="hw-tester-all-ports" ${supported ? '' : 'disabled'}>
            <span>Show all serial ports (if your board uses a non-Espressif bridge)</span>
          </label>
          <p class="hw-status" id="hw-tester-status" aria-live="polite">
            Plug in your OctoPad with USB-C and click Connect via USB.
          </p>

          <div class="hw-mini-wrap">
            <div class="hw-section-head">
              <span>Live key mirror</span>
              <strong id="hw-last-press">Waiting for press</strong>
            </div>
            <div class="hw-mini-keys" id="hw-mini-keys" aria-label="Live physical button status"></div>
          </div>

          <div class="hw-section">
            <div class="hw-section-head"><span>Device INFO</span><span id="hw-info-badge">Offline</span></div>
            <dl class="hw-info-grid" id="hw-info-grid">
              <div><dt>Name</dt><dd data-info="name">n/a</dd></div>
              <div><dt>Firmware</dt><dd data-info="version">n/a</dd></div>
              <div><dt>Mode</dt><dd data-info="mode">n/a</dd></div>
              <div><dt>Host</dt><dd data-info="host">n/a</dd></div>
              <div><dt>Link</dt><dd data-info="link">n/a</dd></div>
              <div><dt>BLE HID</dt><dd data-info="hid">n/a</dd></div>
              <div><dt>Actions</dt><dd data-info="actions">n/a</dd></div>
              <div><dt>Capabilities</dt><dd data-info="caps">n/a</dd></div>
            </dl>
          </div>

          <fieldset class="hw-controls" id="hw-controls" disabled>
            <legend class="sr-only">Quick pad controls</legend>

            <div class="hw-control-row">
              <span>Layer</span>
              <div class="seg hw-seg" role="group" aria-label="Pad layer">
                <button type="button" id="hw-mode-desk" aria-pressed="false">Desktop</button>
                <button type="button" id="hw-mode-ha" aria-pressed="false">Home Assistant</button>
              </div>
            </div>

            <div class="hw-control-row">
              <span>Host slot</span>
              <div class="seg hw-seg" role="group" aria-label="Active host slot">
                <button type="button" id="hw-host-1" aria-pressed="false">Host 1</button>
                <button type="button" id="hw-host-2" aria-pressed="false">Host 2</button>
              </div>
            </div>

            <form class="hw-form" id="hw-name-form" novalidate>
              <label for="hw-name-input">Pad name (1 to 24 characters)</label>
              <div class="hw-inline">
                <input id="hw-name-input" type="text" maxlength="24" autocomplete="off" spellcheck="false" placeholder="OctoPad">
                <button type="submit" class="btn small ghost">Save name</button>
              </div>
            </form>

            <form class="hw-form" id="hw-timing-form" novalidate>
              <label>Timing engine (ms)</label>
              <div class="hw-timing-grid">
                <div>
                  <label for="hw-t-debounce">Debounce</label>
                  <input id="hw-t-debounce" type="number" min="0" max="200" step="1" value="25">
                </div>
                <div>
                  <label for="hw-t-click">Click</label>
                  <input id="hw-t-click" type="number" min="50" max="2000" step="1" value="250">
                </div>
                <div>
                  <label for="hw-t-hold">Hold</label>
                  <input id="hw-t-hold" type="number" min="100" max="3000" step="1" value="450">
                </div>
              </div>
              <div class="hw-inline-actions">
                <button type="submit" class="btn small ghost">Apply timings</button>
                <button type="button" class="btn small ghost" id="hw-reset-btn">Reset defaults</button>
                <button type="button" class="btn small ghost" id="hw-restart-btn">Restart pad</button>
              </div>
            </form>
          </fieldset>

          <details class="hw-log-box">
            <summary>Live serial log</summary>
            <div class="hw-log-head">
              <span>Last ${MAX_LOG_LINES} lines (TX / RX)</span>
              <button type="button" class="hw-link" id="hw-log-clear">Clear</button>
            </div>
            <pre class="hw-log" id="hw-log" data-lenis-prevent></pre>
          </details>
        </section>

        <section id="hw-panel-flasher" role="tabpanel" aria-labelledby="hw-tab-flasher" hidden>
          <div class="hw-source-tabs" role="group" aria-label="Firmware source">
            <button type="button" id="hw-src-official" aria-pressed="true">Official firmware</button>
            <button type="button" id="hw-src-local" aria-pressed="false">Local .bin file</button>
          </div>

          <div class="hw-source-card" id="hw-official-card">
            <div class="hw-source-title">
              <strong id="hw-fw-version">Loading manifest...</strong>
              <span class="hw-pill">ESP32-C3</span>
            </div>
            <p class="hw-source-meta" id="hw-fw-meta">Checking bundled factory image...</p>
          </div>

          <div class="hw-source-card" id="hw-local-card" hidden>
            <label class="hw-file-label" for="hw-file-input">Choose a .bin firmware image</label>
            <input id="hw-file-input" type="file" accept=".bin">
            <p class="hw-source-meta" id="hw-local-meta">Select a merged factory image (0x0) or an app-only image (0x10000).</p>
            <p class="hw-inline-warn" id="hw-local-warn" hidden></p>
          </div>

          <label class="hw-check">
            <input type="checkbox" id="hw-erase-all">
            <span>Erase all flash before writing (leave unchecked to keep name, timings, and Bluetooth bonds)</span>
          </label>
          <label class="hw-check">
            <input type="checkbox" id="hw-flash-all-ports" ${supported ? '' : 'disabled'}>
            <span>Show all serial ports</span>
          </label>

          <button type="button" class="btn hw-flash-btn" id="hw-flash-btn" ${supported ? '' : 'disabled'}>Flash ESP32-C3</button>

          <div class="hw-progress-wrap" id="hw-progress-wrap" hidden>
            <div class="hw-progress-bar"><i id="hw-progress-fill"></i></div>
            <div class="hw-progress-meta">
              <span id="hw-flash-stage">Ready</span>
              <strong id="hw-flash-pct">0%</strong>
            </div>
          </div>

          <div class="hw-banner hw-ok" id="hw-flash-done" hidden>
            <strong>Flash complete.</strong>
            <span>Your OctoPad is restarting. Wait a couple of seconds, then test your keys live.</span>
            <button type="button" class="btn small" id="hw-open-tester-after">Open Live Tester</button>
          </div>

          <p class="hw-status" id="hw-flash-status" aria-live="polite"></p>

          <details class="hw-log-box" id="hw-flash-log-box" open>
            <summary>Flash log</summary>
            <pre class="hw-log" id="hw-flash-log" data-lenis-prevent></pre>
          </details>

          <p class="hw-tip">
            <strong>Board not detected?</strong> Close the OctoPad desktop app if it is open. On a blank ESP32-C3 SuperMini, hold <strong>BOOT</strong>, tap <strong>RESET</strong>, release <strong>BOOT</strong>, then click Flash ESP32-C3 again.
          </p>
        </section>
      </div>
    </aside>
  `;

  const el = (id) => root.querySelector(`#${id}`);
  const dock = el('hw-dock');
  const dockLabel = el('hw-dock-label');
  const drawer = el('hw-drawer');
  const closeBtn = el('hw-close');
  const tabTester = el('hw-tab-tester');
  const tabFlasher = el('hw-tab-flasher');
  const panelTester = el('hw-panel-tester');
  const panelFlasher = el('hw-panel-flasher');

  const connectBtn = el('hw-connect-btn');
  const refreshBtn = el('hw-refresh-btn');
  const jumpPadBtn = el('hw-jump-pad');
  const testerAllPorts = el('hw-tester-all-ports');
  const testerStatus = el('hw-tester-status');
  const lastPressEl = el('hw-last-press');
  const miniKeysWrap = el('hw-mini-keys');
  const infoBadge = el('hw-info-badge');
  const controls = el('hw-controls');
  const modeDeskBtn = el('hw-mode-desk');
  const modeHaBtn = el('hw-mode-ha');
  const host1Btn = el('hw-host-1');
  const host2Btn = el('hw-host-2');
  const nameForm = el('hw-name-form');
  const nameInput = el('hw-name-input');
  const timingForm = el('hw-timing-form');
  const tDebounce = el('hw-t-debounce');
  const tClick = el('hw-t-click');
  const tHold = el('hw-t-hold');
  const resetBtn = el('hw-reset-btn');
  const restartBtn = el('hw-restart-btn');
  const logEl = el('hw-log');
  const logClearBtn = el('hw-log-clear');

  const srcOfficialBtn = el('hw-src-official');
  const srcLocalBtn = el('hw-src-local');
  const officialCard = el('hw-official-card');
  const localCard = el('hw-local-card');
  const fwVersionEl = el('hw-fw-version');
  const fwMetaEl = el('hw-fw-meta');
  const fileInput = el('hw-file-input');
  const localMetaEl = el('hw-local-meta');
  const localWarnEl = el('hw-local-warn');
  const eraseAllInput = el('hw-erase-all');
  const flashAllPorts = el('hw-flash-all-ports');
  const flashBtn = el('hw-flash-btn');
  const progressWrap = el('hw-progress-wrap');
  const progressFill = el('hw-progress-fill');
  const flashStageEl = el('hw-flash-stage');
  const flashPctEl = el('hw-flash-pct');
  const flashDoneEl = el('hw-flash-done');
  const openTesterAfterBtn = el('hw-open-tester-after');
  const flashStatus = el('hw-flash-status');
  const flashLogEl = el('hw-flash-log');

  const miniKeys = KEYS.map((k) => {
    const box = document.createElement('div');
    box.className = 'hw-mini-key';
    box.innerHTML = `<b>${k.id}</b><span>${k.letter}</span>`;
    miniKeysWrap.append(box);
    return box;
  });
  const miniTimers = new Array(KEYS.length).fill(null);

  function flashMiniKey(index, trigger) {
    const box = miniKeys[index];
    if (!box) return;
    if (miniTimers[index]) clearTimeout(miniTimers[index]);
    box.classList.add('lit');
    const ms = trigger === 'hold' ? 420 : trigger === 'double' ? 320 : 200;
    miniTimers[index] = setTimeout(() => {
      box.classList.remove('lit');
      miniTimers[index] = null;
    }, ms);
  }

  function appendLog(dir, text) {
    const ts = new Date().toLocaleTimeString([], { hour12: false });
    logLines.push(`${ts} ${dir.toUpperCase()} ${text}`);
    if (logLines.length > MAX_LOG_LINES) logLines.shift();
    logEl.textContent = logLines.join('\n');
    logEl.scrollTop = logEl.scrollHeight;
  }

  function appendFlashLog(text) {
    const clean = String(text).replace(/\r/g, '');
    if (!clean) return;
    flashLogLines.push(clean);
    if (flashLogLines.length > MAX_FLASH_LOG_LINES) flashLogLines.shift();
    flashLogEl.textContent = flashLogLines.join('\n');
    flashLogEl.scrollTop = flashLogEl.scrollHeight;
  }

  function setStatus(target, text, tone = '') {
    target.textContent = text;
    target.dataset.tone = tone;
  }

  function updateDock() {
    dock.classList.toggle('is-flashing', flashing);
    dock.classList.toggle('is-connected', !flashing && serial.isConnected());
    if (flashing) {
      dockLabel.textContent = `Flashing ${flashPercent}%`;
    } else if (serial.isConnected()) {
      dockLabel.textContent = `${padName} · Live`;
    } else {
      dockLabel.textContent = 'Connect / Flash Pad';
    }
  }

  function renderInfo(info) {
    connectedInfo = info;
    const setField = (key, val) => {
      const node = root.querySelector(`[data-info="${key}"]`);
      if (node) node.textContent = val;
    };

    if (!info) {
      infoBadge.textContent = 'Offline';
      ['name', 'version', 'mode', 'host', 'link', 'hid', 'actions', 'caps'].forEach((k) =>
        setField(k, 'n/a')
      );
      modeDeskBtn.setAttribute('aria-pressed', 'false');
      modeHaBtn.setAttribute('aria-pressed', 'false');
      host1Btn.setAttribute('aria-pressed', 'false');
      host2Btn.setAttribute('aria-pressed', 'false');
      return;
    }

    const isHa = String(info.mode).toUpperCase() === 'HA';
    padName = info.name || padName;
    infoBadge.textContent = info.app ? 'Live (app=1)' : 'Idle (app=0)';
    setField('name', info.name || 'OctoPad');
    setField('version', info.version ? `v${info.version}` : 'unknown');
    setField('mode', isHa ? 'Home Assistant' : 'Desktop');
    setField('host', `Host ${info.host} of ${info.hosts}`);
    setField('link', info.link || 'AUTO');
    setField('hid', info.hid ? 'Connected' : 'Idle');
    setField('actions', String(info.actions ?? 0));
    setField(
      'caps',
      info.caps?.length
        ? `${info.caps.join(', ')}${info.capson?.length ? ` (on: ${info.capson.join(', ')})` : ''}`
        : 'none'
    );

    modeDeskBtn.setAttribute('aria-pressed', String(!isHa));
    modeHaBtn.setAttribute('aria-pressed', String(isHa));
    host1Btn.setAttribute('aria-pressed', String(info.host === 1));
    host2Btn.setAttribute('aria-pressed', String(info.host === 2));

    if (document.activeElement !== nameInput) nameInput.value = info.name || '';
    if (document.activeElement !== tDebounce) tDebounce.value = String(info.debounce);
    if (document.activeElement !== tClick) tClick.value = String(info.click);
    if (document.activeElement !== tHold) tHold.value = String(info.hold);

    onLayerSync?.(isHa);
    onHostSync?.(info.host);
    updateDock();
  }

  function setConnectedState(on) {
    controls.disabled = !on;
    refreshBtn.disabled = !on;
    connectBtn.textContent = on ? 'Disconnect' : 'Connect via USB';
    connectBtn.classList.toggle('ghost', on);
    if (!on) {
      renderInfo(null);
      lastPressEl.textContent = 'Waiting for press';
    }
    updateDock();
  }

  const serial = createPadSerial({
    onLog: (dir, line) => appendLog(dir, line),
    onMessage(msg) {
      if (msg.type === 'button') {
        const key = KEYS[msg.buttonIndex];
        lastPressEl.textContent = `${key.id} · ${TRIGGER_NAMES[msg.trigger]}${msg.byPad ? ' (PAD)' : ''}`;
        flashMiniKey(msg.buttonIndex, msg.trigger);
        onLayerSync?.(msg.ha);
        if (connectedInfo) {
          renderInfo({ ...connectedInfo, mode: msg.ha ? 'HA' : 'DESKTOP' });
        }
        onPhysicalButton?.(msg);
      } else if (msg.type === 'info') {
        renderInfo(msg.info);
      } else if (msg.type === 'mode_ok') {
        onLayerSync?.(msg.ha);
        if (connectedInfo) {
          renderInfo({ ...connectedInfo, mode: msg.ha ? 'HA' : 'DESKTOP' });
        }
      } else if (msg.type === 'host_ok') {
        onHostSync?.(msg.host);
        if (connectedInfo) {
          renderInfo({ ...connectedInfo, host: msg.host });
        }
      } else if (msg.type === 'name_ok') {
        padName = msg.name;
        if (connectedInfo) {
          renderInfo({ ...connectedInfo, name: msg.name });
        }
      } else if (msg.type === 'timing_ok' && connectedInfo) {
        renderInfo({
          ...connectedInfo,
          debounce: msg.debounce,
          click: msg.click,
          hold: msg.hold,
        });
      }
    },
    onDisconnect(reason) {
      setConnectedState(false);
      setStatus(testerStatus, reason || 'Disconnected from pad.');
    },
  });

  async function refreshInfo() {
    if (!serial.isConnected()) return;
    try {
      const reply = await serial.request('INFO', {
        match: (msg) => msg.type === 'info',
        timeoutMs: 2500,
      });
      renderInfo(reply.info);
    } catch (err) {
      setStatus(testerStatus, err.message, 'err');
    }
  }

  function setTab(tab) {
    activeTab = tab;
    const isTester = tab === 'tester';
    tabTester.setAttribute('aria-selected', String(isTester));
    tabFlasher.setAttribute('aria-selected', String(!isTester));
    panelTester.hidden = !isTester;
    panelFlasher.hidden = isTester;
    if (!isTester && !bundledManifest) ensureManifest();
  }

  function open(tab) {
    if (tab) setTab(tab);
    isOpen = true;
    drawer.hidden = false;
    dock.setAttribute('aria-expanded', 'true');
  }

  function close() {
    isOpen = false;
    drawer.hidden = true;
    dock.setAttribute('aria-expanded', 'false');
  }

  function toggle() {
    if (isOpen) close();
    else open();
  }

  async function ensureManifest() {
    try {
      bundledManifest = await loadBundledManifest();
      fwVersionEl.textContent = `OctoPad firmware v${bundledManifest.version}`;
      fwMetaEl.textContent = `${formatBytes(bundledManifest.size)} merged image at 0x${bundledManifest.address.toString(16)} · SHA-256 ${bundledManifest.sha256.slice(0, 12)}...`;
      updateFlashButtonState();
    } catch (err) {
      fwVersionEl.textContent = 'Manifest unavailable';
      fwMetaEl.textContent = err.message;
      updateFlashButtonState();
    }
  }

  function updateFlashButtonState() {
    if (!supported || flashing) {
      flashBtn.disabled = true;
      return;
    }
    if (sourceMode === 'official') {
      flashBtn.disabled = !bundledManifest;
    } else {
      flashBtn.disabled = !localFile || !localFile.info.valid;
    }
  }

  function setSourceMode(mode) {
    sourceMode = mode;
    const isOfficial = mode === 'official';
    srcOfficialBtn.setAttribute('aria-pressed', String(isOfficial));
    srcLocalBtn.setAttribute('aria-pressed', String(!isOfficial));
    officialCard.hidden = !isOfficial;
    localCard.hidden = isOfficial;
    updateFlashButtonState();
  }

  dock.addEventListener('click', toggle);
  closeBtn.addEventListener('click', close);
  tabTester.addEventListener('click', () => setTab('tester'));
  tabFlasher.addEventListener('click', () => setTab('flasher'));
  srcOfficialBtn.addEventListener('click', () => setSourceMode('official'));
  srcLocalBtn.addEventListener('click', () => setSourceMode('local'));
  openTesterAfterBtn.addEventListener('click', () => setTab('tester'));
  jumpPadBtn.addEventListener('click', () => {
    onJumpToPad?.();
  });
  logClearBtn.addEventListener('click', () => {
    logLines = [];
    logEl.textContent = '';
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isOpen) close();
  });

  connectBtn.addEventListener('click', async () => {
    if (serial.isConnected()) {
      await serial.disconnect('Disconnected from pad.');
      return;
    }
    connectBtn.disabled = true;
    setStatus(testerStatus, 'Waiting for USB serial port selection...');
    try {
      const { hello, info } = await serial.connect({ allPorts: testerAllPorts.checked });
      padName = hello.name || 'OctoPad';
      setConnectedState(true);
      if (info) renderInfo(info);
      setStatus(
        testerStatus,
        `Connected to ${padName} (v${hello.version || '?'}). Press a physical key to see it light up.`,
        'ok'
      );
    } catch (err) {
      if (err?.name === 'NotFoundError') {
        setStatus(testerStatus, 'Port selection cancelled.');
      } else {
        setStatus(testerStatus, err?.message || String(err), 'err');
      }
    } finally {
      connectBtn.disabled = !supported;
    }
  });

  refreshBtn.addEventListener('click', () => refreshInfo());

  async function runMode(target) {
    try {
      await serial.request(`MODE:${target}`, {
        match: (msg) => msg.type === 'mode_ok' || msg.type === 'mode_err',
      });
      await refreshInfo();
      setStatus(testerStatus, `Layer set to ${target === 'HA' ? 'Home Assistant' : 'Desktop'}.`, 'ok');
    } catch (err) {
      setStatus(testerStatus, err.message, 'err');
    }
  }
  modeDeskBtn.addEventListener('click', () => runMode('DESKTOP'));
  modeHaBtn.addEventListener('click', () => runMode('HA'));

  async function runHost(slot) {
    try {
      const reply = await serial.request(`HOST:${slot}`, {
        match: (msg) => msg.type === 'host_ok' || msg.type === 'host_err',
      });
      if (reply.type === 'host_err') {
        setStatus(testerStatus, `Host ${slot} could not be selected (no bond or slot refused).`, 'err');
        return;
      }
      await refreshInfo();
      setStatus(testerStatus, `Switched to Host ${reply.host}.`, 'ok');
    } catch (err) {
      setStatus(testerStatus, err.message, 'err');
    }
  }
  host1Btn.addEventListener('click', () => runHost(1));
  host2Btn.addEventListener('click', () => runHost(2));

  nameForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const check = validateName(nameInput.value);
    if (!check.ok) {
      setStatus(testerStatus, check.error, 'err');
      return;
    }
    try {
      const reply = await serial.request(`NAME:${check.value}`, {
        match: (msg) => msg.type === 'name_ok' || msg.type === 'name_err',
      });
      if (reply.type === 'name_err') {
        setStatus(testerStatus, `Pad rejected name (${reply.reason}).`, 'err');
        return;
      }
      setStatus(testerStatus, `Pad renamed to "${reply.name}".`, 'ok');
      await refreshInfo();
    } catch (err) {
      setStatus(testerStatus, err.message, 'err');
    }
  });

  timingForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const check = validateTiming(tDebounce.value, tClick.value, tHold.value);
    if (!check.ok) {
      setStatus(testerStatus, check.error, 'err');
      return;
    }
    const { debounce, click, hold } = check.value;
    try {
      const reply = await serial.request(`TIMING:${debounce},${click},${hold}`, {
        match: (msg) => msg.type === 'timing_ok' || msg.type === 'timing_err',
      });
      if (reply.type === 'timing_err') {
        setStatus(testerStatus, 'Pad rejected timing values.', 'err');
        return;
      }
      setStatus(testerStatus, `Timings saved (${debounce}, ${click}, ${hold} ms).`, 'ok');
      await refreshInfo();
    } catch (err) {
      setStatus(testerStatus, err.message, 'err');
    }
  });

  resetBtn.addEventListener('click', async () => {
    try {
      await serial.request('RESET', { match: (msg) => msg.type === 'reset_ok' });
      setStatus(testerStatus, 'Default timings, link policy, and layer restored.', 'ok');
      await refreshInfo();
    } catch (err) {
      setStatus(testerStatus, err.message, 'err');
    }
  });

  restartBtn.addEventListener('click', async () => {
    try {
      await serial.request('RESTART', {
        match: (msg) => msg.type === 'rebooting',
        timeoutMs: 1500,
      }).catch(() => {});
      await serial.disconnect('Pad is restarting. Reconnect in a couple of seconds.');
    } catch (err) {
      setStatus(testerStatus, err.message, 'err');
    }
  });

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) {
      localFile = null;
      localMetaEl.textContent = 'Select a merged factory image (0x0) or an app-only image (0x10000).';
      localWarnEl.hidden = true;
      updateFlashButtonState();
      return;
    }
    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      const info = inspectFirmwareBinary(bytes);
      localFile = { name: file.name, bytes, info };
      const label = info.kind === 'merged'
        ? 'Merged factory image'
        : info.kind === 'app'
          ? 'App-only image'
          : 'Unrecognized image';
      localMetaEl.textContent = `${file.name} · ${formatBytes(bytes.length)} · ${label} at 0x${info.address.toString(16)}`;
      localWarnEl.hidden = !info.warning;
      localWarnEl.textContent = info.warning || '';
    } catch (err) {
      localFile = null;
      localWarnEl.hidden = false;
      localWarnEl.textContent = err.message;
    }
    updateFlashButtonState();
  });

  flashBtn.addEventListener('click', async () => {
    if (flashing || !supported) return;
    flashing = true;
    flashPercent = 0;
    flashDoneEl.hidden = true;
    flashLogLines = [];
    flashLogEl.textContent = '';
    progressWrap.hidden = false;
    progressFill.style.transform = 'scaleX(0)';
    flashPctEl.textContent = '0%';
    setStatus(flashStatus, '');
    updateFlashButtonState();
    updateDock();

    try {
      if (serial.isConnected()) {
        appendFlashLog('Releasing USB port from Live Tester...');
        await serial.disconnect('USB port released for flashing.');
      }

      let bytes;
      let address = 0;
      if (sourceMode === 'official') {
        if (!bundledManifest) await ensureManifest();
        flashStageEl.textContent = 'Downloading and verifying firmware...';
        appendFlashLog(`Fetching ${bundledManifest.file} (v${bundledManifest.version})...`);
        bytes = await loadBundledFirmware(bundledManifest);
        address = bundledManifest.address ?? 0;
        appendFlashLog(`Checksum verified (${formatBytes(bytes.length)}).`);
      } else {
        if (!localFile || !localFile.info.valid) {
          throw new Error('Choose a valid ESP32-C3 .bin firmware image first.');
        }
        bytes = localFile.bytes;
        address = localFile.info.address;
        appendFlashLog(`Using local file ${localFile.name} at 0x${address.toString(16)}.`);
      }

      await flashEsp32C3({
        bytes,
        address,
        eraseAll: eraseAllInput.checked,
        allPorts: flashAllPorts.checked,
        onStage(text) {
          flashStageEl.textContent = text;
        },
        onLog(line) {
          appendFlashLog(line);
        },
        onProgress(written, total) {
          const pct = total > 0 ? Math.min(100, Math.round((written / total) * 100)) : 0;
          flashPercent = pct;
          progressFill.style.transform = `scaleX(${pct / 100})`;
          flashPctEl.textContent = `${pct}%`;
          updateDock();
        },
      });

      flashDoneEl.hidden = false;
      setStatus(flashStatus, 'Firmware flashed and verified.', 'ok');
    } catch (err) {
      if (err?.name === 'NotFoundError') {
        flashStageEl.textContent = 'Cancelled';
        setStatus(flashStatus, 'Port selection cancelled.');
      } else {
        const message = err?.message || String(err);
        flashStageEl.textContent = 'Flash failed';
        appendFlashLog(`Error: ${message}`);
        setStatus(flashStatus, message, 'err');
      }
    } finally {
      flashing = false;
      updateFlashButtonState();
      updateDock();
    }
  });

  ensureManifest();
  return { open, close, setTab };
}
