import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createTrigger, CLICK_MS, HOLD_MS } from '../src/trigger.js';
import { KEYS, describe } from '../src/keymap.js';

function setup(t) {
  mock.timers.enable({ apis: ['setTimeout'] });
  t.after(() => mock.timers.reset());
  const fired = [];
  return [createTrigger((k) => fired.push(k)), fired, (ms) => mock.timers.tick(ms)];
}

test('one tap is a single click, reported after the double-click window', (t) => {
  const [k, fired, tick] = setup(t);
  k.press(); tick(80); k.release();
  tick(CLICK_MS - 1);
  assert.deepEqual(fired, []);
  tick(1);
  assert.deepEqual(fired, ['single']);
});

test('two quick taps are one double click', (t) => {
  const [k, fired, tick] = setup(t);
  k.press(); tick(60); k.release(); tick(100); k.press(); tick(60); k.release();
  tick(1000);
  assert.deepEqual(fired, ['double']);
});

test('a long press is a hold, and its release adds nothing', (t) => {
  const [k, fired, tick] = setup(t);
  k.press(); tick(HOLD_MS); k.release(); tick(1000);
  assert.deepEqual(fired, ['hold']);
});

test('a cancelled press fires nothing', (t) => {
  const [k, fired, tick] = setup(t);
  k.press(); k.cancel(); tick(1000);
  assert.deepEqual(fired, []);
});

test('keymap: eight keys, B1 switches layer and host, layers differ', () => {
  assert.equal(KEYS.map((k) => k.letter).join(''), 'CODEBASH');
  assert.equal(describe(0, 'single', false), 'Switch to Home Assistant Mode');
  assert.equal(describe(0, 'double', false), 'Show active host (LED blinks 1x or 2x)');
  assert.equal(describe(0, 'hold', false), 'Switch computer');
  assert.equal(describe(0, 'double', true), 'Show active host (LED blinks 1x or 2x)');
  assert.equal(describe(0, 'hold', true), 'Switch computer');
  assert.equal(describe(1, 'single', false), 'Open terminal');
  assert.equal(describe(1, 'single', true), 'Home Assistant key 1');
  assert.equal(describe(1, 'double', false), null);
});
