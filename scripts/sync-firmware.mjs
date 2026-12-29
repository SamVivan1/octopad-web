import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const webRoot = resolve(import.meta.dirname, '..');
const fwRoot = resolve(webRoot, '..', 'octopad-firmware');
const versionPath = resolve(fwRoot, 'VERSION');
const factoryPath = resolve(fwRoot, 'build', 'octopad.ino.factory.bin');
const outDir = resolve(webRoot, 'public', 'firmware');
const manifestPath = resolve(outDir, 'manifest.json');

if (!existsSync(fwRoot)) {
  console.error('firmware:sync requires sibling ../octopad-firmware repository.');
  process.exit(1);
}
if (!existsSync(versionPath) || !existsSync(factoryPath)) {
  console.error(`Missing ${factoryPath}. Run scripts/build_firmware.sh in ../octopad-firmware first.`);
  process.exit(1);
}

const version = readFileSync(versionPath, 'utf8').trim();
const bytes = readFileSync(factoryPath);

if (bytes.length <= 0x10000) {
  throw new Error(`Factory image is too small (${bytes.length} bytes).`);
}
if (bytes[0] !== 0xe9) {
  throw new Error('Factory image missing ESP32 bootloader header (0xE9) at offset 0x0.');
}
if (bytes[0x10000] !== 0xe9) {
  throw new Error('Factory image missing ESP32 application header (0xE9) at offset 0x10000.');
}

const sha256 = createHash('sha256').update(bytes).digest('hex');
const file = `octopad-${version}-merged.bin`;

mkdirSync(outDir, { recursive: true });
for (const entry of readdirSync(outDir)) {
  if (/^octopad-.*-merged\.bin$/.test(entry) && entry !== file) {
    rmSync(resolve(outDir, entry));
  }
}

writeFileSync(resolve(outDir, file), bytes);
const manifest = {
  version,
  file,
  address: 0,
  sha256,
  size: bytes.length,
  chip: 'ESP32-C3',
  flashMode: 'keep',
  flashFreq: 'keep',
  flashSize: 'keep',
};
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

console.log(`firmware:sync: wrote ${file} (${bytes.length} bytes, sha256 ${sha256.slice(0, 12)}...)`);
