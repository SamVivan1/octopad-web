import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const checkOnly = process.argv.includes('--check');
const webRoot = resolve(import.meta.dirname, '..');
const rsRoot = resolve(webRoot, '..', 'octopad-rs');
const fwRoot = resolve(webRoot, '..', 'octopad-firmware');
const versionsPath = resolve(webRoot, 'src/docs/versions.json');

const REQUIRED_FIELDS = [
  'appVersion',
  'appBaseVersion',
  'appCommitCount',
  'appCommit',
  'appLatestTag',
  'firmwareVersion',
  'firmwareCommit',
  'protocolVersion',
  'configSchemaVersion',
  'pinout',
  'timings',
  'actionKinds',
  'updatedAt',
];

function git(cwd, args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
}

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function validateVersionsSchema(data) {
  const errors = [];
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return ['versions.json must be a JSON object'];
  }
  for (const field of REQUIRED_FIELDS) {
    if (!(field in data)) errors.push(`Missing required field: ${field}`);
  }
  if (!Array.isArray(data.pinout) || data.pinout.length !== 8 || !data.pinout.every(Number.isInteger)) {
    errors.push('pinout must be an array of 8 integers');
  }
  if (!Array.isArray(data.actionKinds) || data.actionKinds.length === 0) {
    errors.push('actionKinds must be a non-empty array');
  } else {
    for (const kind of data.actionKinds) {
      if (!kind || typeof kind.id !== 'string' || typeof kind.label !== 'string') {
        errors.push(`Invalid actionKinds entry: ${JSON.stringify(kind)}`);
        break;
      }
    }
  }
  if (
    !data.timings ||
    !Number.isInteger(data.timings.debounceMs) ||
    !Number.isInteger(data.timings.clickMs) ||
    !Number.isInteger(data.timings.holdMs)
  ) {
    errors.push('timings must include integer debounceMs, clickMs, and holdMs');
  }
  return errors;
}

function parseLiveData() {
  const cargoToml = readFileSync(resolve(rsRoot, 'Cargo.toml'), 'utf8');
  const baseMatch = cargoToml.match(/^version\s*=\s*"(\d+\.\d+)\.\d+"/m);
  if (!baseMatch) throw new Error('Could not parse workspace major.minor version from octopad-rs/Cargo.toml');
  const appBaseVersion = baseMatch[1];

  const appCommitCount = Number.parseInt(git(rsRoot, ['rev-list', '--count', 'HEAD']), 10);
  if (!Number.isInteger(appCommitCount)) throw new Error('Could not parse commit count from octopad-rs');
  const appVersion = `${appBaseVersion}.${appCommitCount}`;
  const appCommit = git(rsRoot, ['rev-parse', '--short', 'HEAD']);
  const appLatestTag = git(rsRoot, ['describe', '--tags', '--abbrev=0']);

  const firmwareVersion = readFileSync(resolve(fwRoot, 'VERSION'), 'utf8').trim();
  const firmwareCommit = git(fwRoot, ['rev-parse', '--short', 'HEAD']);

  const protocolMd = readFileSync(resolve(fwRoot, 'docs/protocol.md'), 'utf8');
  const protoMatch = protocolMd.match(/proto=(\d+)/);
  if (!protoMatch) throw new Error('Could not parse proto=<n> from octopad-firmware/docs/protocol.md');
  const protocolVersion = Number.parseInt(protoMatch[1], 10);

  const configRs = readFileSync(resolve(rsRoot, 'crates/octopad-core/src/config.rs'), 'utf8');
  const schemaMatch = configRs.match(/CURRENT_SCHEMA_VERSION:\s*u32\s*=\s*(\d+)/);
  if (!schemaMatch) throw new Error('Could not parse CURRENT_SCHEMA_VERSION from config.rs');
  const configSchemaVersion = Number.parseInt(schemaMatch[1], 10);

  const rsPinMatch = configRs.match(/PINOUT:\s*\[u8;\s*8\]\s*=\s*\[([^\]]+)\]/);
  if (!rsPinMatch) throw new Error('Could not parse PINOUT from config.rs');
  const pinout = rsPinMatch[1].split(',').map((n) => Number.parseInt(n.trim(), 10));

  const ino = readFileSync(resolve(fwRoot, 'octopad/octopad.ino'), 'utf8');
  const fwPinMatch = ino.match(/const\s+uint8_t\s+buttonPins\[\]\s*=\s*\{([^}]+)\}/);
  if (!fwPinMatch) throw new Error('Could not parse buttonPins[] from octopad.ino');
  const fwPinout = fwPinMatch[1].split(',').map((n) => Number.parseInt(n.trim(), 10));
  if (JSON.stringify(pinout) !== JSON.stringify(fwPinout)) {
    throw new Error(`Pinout mismatch between octopad-rs (${pinout.join(',')}) and octopad-firmware (${fwPinout.join(',')})`);
  }

  const kindsMatch = configRs.match(/pub\s+const\s+KINDS:\s*\[[^\]]+\]\s*=\s*\[([\s\S]*?)\];/);
  if (!kindsMatch) throw new Error('Could not parse Action::KINDS from config.rs');
  const actionKinds = [...kindsMatch[1].matchAll(/\(\s*"([^"]+)"\s*,\s*"([^"]+)"\s*\)/g)].map((m) => ({
    id: m[1],
    label: m[2],
  }));
  if (actionKinds.length === 0) throw new Error('Parsed zero entries from Action::KINDS');

  const debounceMatch = ino.match(/#define\s+DEFAULT_DEBOUNCE_MS\s+(\d+)/);
  const clickMatch = ino.match(/#define\s+DEFAULT_CLICK_TIMEOUT_MS\s+(\d+)/);
  const holdMatch = ino.match(/#define\s+DEFAULT_HOLD_TIMEOUT_MS\s+(\d+)/);
  if (!debounceMatch || !clickMatch || !holdMatch) {
    throw new Error('Could not parse default timing defines from octopad.ino');
  }

  return {
    appVersion,
    appBaseVersion,
    appCommitCount,
    appCommit,
    appLatestTag,
    firmwareVersion,
    firmwareCommit,
    protocolVersion,
    configSchemaVersion,
    pinout,
    timings: {
      debounceMs: Number.parseInt(debounceMatch[1], 10),
      clickMs: Number.parseInt(clickMatch[1], 10),
      holdMs: Number.parseInt(holdMatch[1], 10),
    },
    actionKinds,
  };
}

function diffObjects(expected, actual) {
  const diffs = [];
  for (const key of Object.keys(expected)) {
    const a = JSON.stringify(actual?.[key]);
    const b = JSON.stringify(expected[key]);
    if (a !== b) diffs.push({ key, current: actual?.[key], live: expected[key] });
  }
  return diffs;
}

const hasSiblings = existsSync(rsRoot) && existsSync(fwRoot);

if (checkOnly) {
  if (!existsSync(versionsPath)) {
    console.error(`Missing ${versionsPath}. Run "npm run docs:sync" with sibling repos present.`);
    process.exit(1);
  }
  const current = readJson(versionsPath);
  const schemaErrors = validateVersionsSchema(current);
  if (schemaErrors.length > 0) {
    console.error('versions.json schema errors:');
    for (const err of schemaErrors) console.error(`  - ${err}`);
    process.exit(1);
  }
  if (!hasSiblings) {
    console.log('docs:check: sibling repos (octopad-rs, octopad-firmware) not found; versions.json schema is valid.');
    process.exit(0);
  }
  const live = parseLiveData();
  const diffs = diffObjects(live, current);
  if (diffs.length > 0) {
    console.error('docs:check: drift detected between src/docs/versions.json and sibling repos:');
    for (const d of diffs) {
      console.error(`  - ${d.key}: docs=${JSON.stringify(d.current)} live=${JSON.stringify(d.live)}`);
    }
    console.error('Run "npm run docs:sync" and update affected pages in src/docs/content/ and changelog.md.');
    process.exit(1);
  }
  console.log(`docs:check: ok (app ${current.appVersion} @ ${current.appCommit}, firmware ${current.firmwareVersion} @ ${current.firmwareCommit}, ${current.actionKinds.length} action kinds).`);
  process.exit(0);
}

if (!hasSiblings) {
  console.error('docs:sync requires sibling ../octopad-rs and ../octopad-firmware repositories.');
  process.exit(1);
}

const live = parseLiveData();
const existing = existsSync(versionsPath) ? readJson(versionsPath) : null;
const diffs = existing ? diffObjects(live, existing) : [{ key: 'initial' }];
const updatedAt = diffs.length > 0 ? new Date().toISOString().slice(0, 10) : existing.updatedAt;
const next = { ...live, updatedAt };

const schemaErrors = validateVersionsSchema(next);
if (schemaErrors.length > 0) {
  throw new Error(`Generated versions.json is invalid: ${schemaErrors.join('; ')}`);
}

mkdirSync(dirname(versionsPath), { recursive: true });
writeFileSync(versionsPath, `${JSON.stringify(next, null, 2)}\n`);

if (diffs.length === 0) {
  console.log(`docs:sync: already up to date (app ${next.appVersion}, firmware ${next.firmwareVersion}).`);
} else {
  console.log(`docs:sync: updated ${versionsPath} (app ${next.appVersion} @ ${next.appCommit}, firmware ${next.firmwareVersion} @ ${next.firmwareCommit}, ${next.actionKinds.length} action kinds).`);
}
