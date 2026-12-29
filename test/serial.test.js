import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createLineSplitter,
  formatBytes,
  inspectFirmwareBinary,
  parseLine,
  validateName,
  validateTiming,
} from '../src/serial-protocol.js';

test('parseLine handles HELLO with colons in device name', () => {
  const msg = parseLine('HELLO:OCTOPAD:Desk:Pad:v2.10.1');
  assert.equal(msg.type, 'hello');
  assert.equal(msg.name, 'Desk:Pad');
  assert.equal(msg.version, '2.10.1');
});

test('parseLine handles INFO including caps, capson, and commas in name', () => {
  const line =
    'INFO:name=Studio,East,mode=HA,link=USB,host=2,hosts=2,proto=2,app=1,hid=0,actions=17,debounce=20,click=280,hold=500,version=2.10.1,caps=padtype|extra,capson=padtype';
  const msg = parseLine(line);
  assert.equal(msg.type, 'info');
  assert.deepEqual(msg.info, {
    name: 'Studio,East',
    mode: 'HA',
    link: 'USB',
    host: 2,
    hosts: 2,
    proto: 2,
    app: true,
    hid: false,
    actions: 17,
    debounce: 20,
    click: 280,
    hold: 500,
    version: '2.10.1',
    caps: ['padtype', 'extra'],
    capson: ['padtype'],
  });
});

test('parseLine handles button events and rejects out-of-range buttons', () => {
  assert.deepEqual(parseLine('[DESKTOP] Button 1 -> SINGLE (LED Feedback Processed)'), {
    type: 'button',
    ha: false,
    buttonIndex: 0,
    trigger: 'single',
    byPad: false,
    line: '[DESKTOP] Button 1 -> SINGLE (LED Feedback Processed)',
  });

  assert.deepEqual(parseLine('[HA] Button 8 -> HOLD (PAD)'), {
    type: 'button',
    ha: true,
    buttonIndex: 7,
    trigger: 'hold',
    byPad: true,
    line: '[HA] Button 8 -> HOLD (PAD)',
  });

  assert.equal(parseLine('[DESKTOP] Button 9 -> SINGLE').type, 'raw');
  assert.equal(parseLine('[DESKTOP] Button 0 -> SINGLE').type, 'raw');
});

test('parseLine handles command replies', () => {
  assert.deepEqual(parseLine('NAME:OK:My Pad').name, 'My Pad');
  assert.equal(parseLine('NAME:ERR:length').type, 'name_err');
  assert.deepEqual(parseLine('TIMING:OK:15,220,400'), {
    type: 'timing_ok',
    debounce: 15,
    click: 220,
    hold: 400,
    line: 'TIMING:OK:15,220,400',
  });
  assert.equal(parseLine('TIMING:ERR').type, 'timing_err');
  assert.equal(parseLine('MODE: DESKTOP').ha, false);
  assert.equal(parseLine('MODE: HOME ASSISTANT').ha, true);
  assert.equal(parseLine('HOST:OK:2').host, 2);
  assert.equal(parseLine('HOST:ERR').type, 'host_err');
  assert.equal(parseLine('RESET:OK').type, 'reset_ok');
  assert.equal(parseLine('REBOOTING').type, 'rebooting');
});

test('createLineSplitter handles split chunks, CRLF, NUL bytes, and blanks', () => {
  const lines = [];
  const splitter = createLineSplitter((line) => lines.push(line));
  splitter.push('\0\r\nHELLO:OCTO');
  splitter.push('PAD:Test:v2.10.1\r\n\r\n');
  splitter.push('[DESKTOP] Button 2 -> DOUBLE\n');
  assert.deepEqual(lines, [
    'HELLO:OCTOPAD:Test:v2.10.1',
    '[DESKTOP] Button 2 -> DOUBLE',
  ]);
});

test('validateName enforces length and rejects control line breaks', () => {
  assert.equal(validateName('').ok, false);
  assert.equal(validateName('   ').ok, false);
  assert.equal(validateName('A'.repeat(24)).ok, true);
  assert.equal(validateName('A'.repeat(25)).ok, false);
  assert.equal(validateName('Bad\nName').ok, false);
  assert.deepEqual(validateName('  WorkPad  '), { ok: true, value: 'WorkPad' });
});

test('validateTiming checks integer bounds', () => {
  assert.deepEqual(validateTiming('0', '50', '100'), {
    ok: true,
    value: { debounce: 0, click: 50, hold: 100 },
  });
  assert.equal(validateTiming('200', '2000', '3000').ok, true);
  assert.equal(validateTiming('201', '250', '450').ok, false);
  assert.equal(validateTiming('25', '49', '450').ok, false);
  assert.equal(validateTiming('25', '250', '3001').ok, false);
  assert.equal(validateTiming('25.5', '250', '450').ok, false);
  assert.equal(validateTiming('abc', '250', '450').ok, false);
});

test('inspectFirmwareBinary distinguishes merged, app-only, and invalid images', () => {
  const merged = new Uint8Array(0x10010);
  merged[0] = 0xe9;
  merged[0x10000] = 0xe9;
  assert.equal(inspectFirmwareBinary(merged).kind, 'merged');
  assert.equal(inspectFirmwareBinary(merged).address, 0x0);
  assert.equal(inspectFirmwareBinary(merged).valid, true);

  const app = new Uint8Array(0x2000);
  app[0] = 0xe9;
  assert.equal(inspectFirmwareBinary(app).kind, 'app');
  assert.equal(inspectFirmwareBinary(app).address, 0x10000);
  assert.equal(inspectFirmwareBinary(app).valid, true);
  assert.ok(inspectFirmwareBinary(app).warning.length > 0);

  const invalid = new Uint8Array(64);
  assert.equal(inspectFirmwareBinary(invalid).kind, 'unknown');
  assert.equal(inspectFirmwareBinary(invalid).valid, false);
  assert.equal(inspectFirmwareBinary(new Uint8Array(0)).valid, false);
});

test('formatBytes formats byte sizes cleanly', () => {
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(formatBytes(1048576), '1.00 MB');
});
