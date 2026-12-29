import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { renderMarkdown, slugify } from '../src/docs/markdown.js';
import { buildSearchIndex, searchDocs } from '../src/docs/search.js';
import { PAGES_META } from '../src/docs/pages-meta.js';

const webRoot = resolve(import.meta.dirname, '..');
const contentDir = resolve(webRoot, 'src/docs/content');
const versions = JSON.parse(readFileSync(resolve(webRoot, 'src/docs/versions.json'), 'utf8'));

function loadPages() {
  return PAGES_META.map((meta) => {
    const filePath = resolve(contentDir, meta.file);
    assert.equal(existsSync(filePath), true, `Missing markdown file: ${meta.file}`);
    const markdown = readFileSync(filePath, 'utf8');
    assert.ok(markdown.trim().length > 100, `Markdown file is unexpectedly short: ${meta.file}`);
    return { ...meta, markdown };
  });
}

test('renderMarkdown escapes HTML, protects code, handles tables and callouts', () => {
  const sample = [
    '## Hello <world>',
    '',
    'Use `foo_bar` and `<host>` literally.',
    '',
    '```sh',
    'echo <version> && ls',
    '```',
    '',
    '| Key | Val |',
    '| :--- | :---: |',
    '| `a_b` | **bold** |',
    '',
    '> [!WARNING]',
    '> Watch out for plain_text tokens.',
    '',
    '[External](https://example.com) and [Internal](#overview)',
    '',
    '## Duplicate',
    '## Duplicate',
  ].join('\n');

  const { html, headings } = renderMarkdown(sample, 'sample');
  assert.match(html, /&lt;world&gt;/);
  assert.match(html, /<code>foo_bar<\/code>/);
  assert.match(html, /<code>&lt;host&gt;<\/code>/);
  assert.match(html, /echo &lt;version&gt; &amp;&amp; ls/);
  assert.match(html, /<div class="table-wrap"><table>/);
  assert.match(html, /text-align:center/);
  assert.match(html, /<strong>bold<\/strong>/);
  assert.match(html, /callout-warning/);
  assert.match(html, /plain_text/);
  assert.match(html, /href="https:\/\/example\.com" target="_blank" rel="noopener"/);
  assert.match(html, /href="#overview"/);
  assert.doesNotMatch(html, /href="#overview" target=/);

  const dupIds = headings.filter((h) => h.text === 'Duplicate').map((h) => h.id);
  assert.deepEqual(dupIds, ['duplicate', 'duplicate-2']);
});

test('searchDocs finds titles, headings, and body keywords', () => {
  const pages = loadPages();
  const index = buildSearchIndex(pages);

  const padtypeHits = searchDocs(index, 'padtype');
  assert.ok(padtypeHits.length > 0);
  assert.ok(padtypeHits.some((h) => h.pageId === 'firmware'));

  const ddcHits = searchDocs(index, 'ddcutil');
  assert.ok(ddcHits.length > 0);
  assert.ok(ddcHits.some((h) => h.pageId === 'actions' || h.pageId === 'install'));

  const act2Hits = searchDocs(index, 'ACT2');
  assert.ok(act2Hits.some((h) => h.pageId === 'protocol'));

  const gpioHits = searchDocs(index, 'GPIO 20');
  assert.ok(gpioHits.some((h) => h.pageId === 'hardware'));
});

test('slugify normalizes inline code and punctuation', () => {
  assert.equal(slugify('The `padtype` capability'), 'the-padtype-capability');
  assert.equal(slugify('Overview & Quick Start'), 'overview-quick-start');
});

test('all docs pages have valid internal links and zero em dashes', () => {
  const pages = loadPages();
  const pageIds = new Set(pages.map((p) => p.id));
  const headingMap = new Map();

  for (const page of pages) {
    assert.equal(page.markdown.includes('\u2014'), false, `Em dash found in ${page.file}`);
    const { headings } = renderMarkdown(page.markdown, page.id);
    headingMap.set(page.id, new Set(headings.map((h) => h.id)));
  }

  for (const file of [
    'index.html',
    'docs/index.html',
    'src/serial-protocol.js',
    'src/webserial.js',
    'src/flasher.js',
    'src/hardware-ui.js',
  ]) {
    const content = readFileSync(resolve(webRoot, file), 'utf8');
    assert.equal(content.includes('\u2014'), false, `Em dash found in ${file}`);
  }

  for (const page of pages) {
    const links = [...page.markdown.matchAll(/\]\(#([^)\s]+)\)/g)].map((m) => m[1]);
    for (const target of links) {
      const [targetPage, targetHeading] = target.split('/');
      assert.equal(pageIds.has(targetPage), true, `Broken internal page link #${target} in ${page.file}`);
      if (targetHeading) {
        const known = headingMap.get(targetPage);
        assert.equal(known.has(targetHeading), true, `Broken internal heading link #${target} in ${page.file}`);
      }
    }
  }
});

test('docs cover all synced action kinds, pinout GPIOs, and 3Z3D attribution', () => {
  const actionsMd = readFileSync(resolve(contentDir, 'actions.md'), 'utf8');
  for (const kind of versions.actionKinds) {
    assert.equal(actionsMd.includes(`\`${kind.id}\``), true, `actions.md missing action kind: ${kind.id}`);
  }

  const hardwareMd = readFileSync(resolve(contentDir, 'hardware.md'), 'utf8');
  for (const pin of versions.pinout) {
    assert.equal(hardwareMd.includes(`GPIO ${pin}`), true, `hardware.md missing GPIO ${pin}`);
  }

  const makerWorldUrl = 'https://makerworld.com/en/models/1899311-esp32-stream-cheap-deck-ble-usb-macro-keyboard';
  assert.equal(hardwareMd.includes(makerWorldUrl), true, 'hardware.md must credit 3Z3D on MakerWorld');
  assert.equal(readFileSync(resolve(webRoot, 'index.html'), 'utf8').includes(makerWorldUrl), true, 'index.html must credit 3Z3D');
});

test('bundled Web Flasher firmware manifest and merged binary match versions.json', () => {
  const fwDir = resolve(webRoot, 'public/firmware');
  const manifestPath = resolve(fwDir, 'manifest.json');
  assert.equal(existsSync(manifestPath), true, 'Missing public/firmware/manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  assert.equal(manifest.version, versions.firmwareVersion, 'Bundled firmware version does not match versions.json');
  assert.equal(manifest.address, 0, 'Merged factory image must flash at offset 0x0');

  const binPath = resolve(fwDir, manifest.file);
  assert.equal(existsSync(binPath), true, `Missing bundled firmware binary: ${manifest.file}`);
  const bytes = readFileSync(binPath);
  assert.equal(bytes.length, manifest.size, 'Bundled firmware size mismatch');
  assert.equal(createHash('sha256').update(bytes).digest('hex'), manifest.sha256, 'Bundled firmware SHA-256 mismatch');
  assert.equal(bytes[0], 0xe9, 'Bundled firmware missing bootloader header (0xE9) at 0x0');
  assert.equal(bytes[0x10000], 0xe9, 'Bundled firmware missing app header (0xE9) at 0x10000');
});
