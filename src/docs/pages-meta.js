// Shared page metadata used by both Vite (manifest.js) and Node tests (test/docs.test.js).
export const GROUPS = ['Getting Started', 'Desktop App', 'Firmware & Hardware', 'Reference'];

export const PAGES_META = [
  {
    id: 'overview',
    group: 'Getting Started',
    title: 'Overview & Quick Start',
    summary: 'What OctoPad is, how the repos fit together, quick start, default keymap, and timing defaults.',
    file: 'overview.md',
  },
  {
    id: 'install',
    group: 'Desktop App',
    title: 'Installation & Building',
    summary: 'Installers for Windows and Linux, checksum verification, runtime packages, and building from source.',
    file: 'install.md',
  },
  {
    id: 'app-guide',
    group: 'Desktop App',
    title: 'App Guide & Configuration',
    summary: 'Pages, Settings tabs, profiles, presets, link arbitration, multi-host setup, config files, and architecture.',
    file: 'app-guide.md',
  },
  {
    id: 'actions',
    group: 'Desktop App',
    title: 'Actions & Monitor Switching',
    summary: 'All 14 action kinds, system presets, media keys, sequences, and DDC/CI monitor input switching.',
    file: 'actions.md',
  },
  {
    id: 'home-assistant',
    group: 'Desktop App',
    title: 'Home Assistant',
    summary: 'Direct HTTP API setup, entity discovery, service calls, webhooks, caching, and token storage.',
    file: 'home-assistant.md',
  },
  {
    id: 'hardware',
    group: 'Firmware & Hardware',
    title: 'Hardware, Wiring & Case',
    summary: 'Parts list, 3Z3D case attribution, GPIO pinout, and status LED feedback patterns.',
    file: 'hardware.md',
  },
  {
    id: 'firmware',
    group: 'Firmware & Hardware',
    title: 'Firmware, Standalone & OTA',
    summary: 'Building and flashing the ESP32-C3 sketch, B1 pad control, standalone HID mode, padtype, and signed BLE OTA.',
    file: 'firmware.md',
  },
  {
    id: 'protocol',
    group: 'Reference',
    title: 'Device Protocol',
    summary: 'USB and BLE framing, GATT UUIDs, command reference, event lines, ACT2 encoding, and test vectors.',
    file: 'protocol.md',
  },
  {
    id: 'troubleshooting',
    group: 'Reference',
    title: 'Troubleshooting',
    summary: 'Common USB, Bluetooth, standalone mode, Linux helper tool, and update issues with fixes.',
    file: 'troubleshooting.md',
  },
  {
    id: 'changelog',
    group: 'Reference',
    title: 'Versions & Releases',
    summary: 'Current documented versions, signed release feeds, recent updates, and how docs stay in sync.',
    file: 'changelog.md',
  },
];
