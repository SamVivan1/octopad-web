import { GROUPS, PAGES_META } from './pages-meta.js';
import VERSIONS from './versions.json';

import overviewMd from './content/overview.md?raw';
import installMd from './content/install.md?raw';
import appGuideMd from './content/app-guide.md?raw';
import actionsMd from './content/actions.md?raw';
import homeAssistantMd from './content/home-assistant.md?raw';
import hardwareMd from './content/hardware.md?raw';
import firmwareMd from './content/firmware.md?raw';
import protocolMd from './content/protocol.md?raw';
import troubleshootingMd from './content/troubleshooting.md?raw';
import changelogMd from './content/changelog.md?raw';

const CONTENT = {
  'overview.md': overviewMd,
  'install.md': installMd,
  'app-guide.md': appGuideMd,
  'actions.md': actionsMd,
  'home-assistant.md': homeAssistantMd,
  'hardware.md': hardwareMd,
  'firmware.md': firmwareMd,
  'protocol.md': protocolMd,
  'troubleshooting.md': troubleshootingMd,
  'changelog.md': changelogMd,
};

export const PAGES = PAGES_META.map((meta) => ({
  ...meta,
  markdown: CONTENT[meta.file],
}));

export { GROUPS, VERSIONS };
