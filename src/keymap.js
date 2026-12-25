// Default keymap, from the octopad-rs README.
export const KEYS = [
  { letter: 'C', id: 'B1', name: 'Mode', desk: ['Switch to Home Assistant Mode', 'Show active host (LED blinks 1x or 2x)', 'Switch computer'] },
  { letter: 'O', id: 'B2', name: 'Terminal', desk: ['Open terminal', null, null] },
  { letter: 'D', id: 'B3', name: 'Screenshot', desk: ['Screenshot of an area', null, null] },
  { letter: 'E', id: 'B4', name: 'Mic mute', desk: ['Toggle mic mute', null, null] },
  { letter: 'B', id: 'B5', name: 'Volume up', desk: ['Volume up 5%', null, null] },
  { letter: 'A', id: 'B6', name: 'Volume down', desk: ['Volume down 5%', null, null] },
  { letter: 'S', id: 'B7', name: 'Lock', desk: ['Lock session', null, null] },
  { letter: 'H', id: 'B8', name: 'Macro', desk: ['Ctrl+Alt+Shift+8', 'Ctrl+Alt+Shift+U', 'Ctrl+Alt+Shift+J'] },
];
export const TRIGGERS = ['single', 'double', 'hold'];
export const TRIGGER_NAMES = { single: 'Single click', double: 'Double click', hold: 'Hold' };

// What a trigger does by default, or null when the slot is free.
export function describe(key, trigger, ha) {
  const t = TRIGGERS.indexOf(trigger);
  if (!ha) return KEYS[key].desk[t];
  if (key === 0) {
    if (t === 0) return 'Switch to Desktop Mode';
    if (t === 1) return 'Show active host (LED blinks 1x or 2x)';
    return 'Switch computer';
  }
  return t === 0 ? `Home Assistant key ${key}` : null;
}
