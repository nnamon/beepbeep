import { describe, expect, it } from 'vitest';
import { isCtrlKey, isStraightKey, paddleOf } from './keys';

describe('keying keys', () => {
  it('the straight key: Space, a VBand adapter\'s Ctrl keys, and [ and ]', () => {
    for (const code of ['Space', 'ControlLeft', 'ControlRight', 'BracketLeft', 'BracketRight']) expect(isStraightKey(code)).toBe(true);
    for (const code of ['KeyA', 'Enter', 'ShiftLeft', 'AltLeft', 'MetaLeft']) expect(isStraightKey(code)).toBe(false);
  });

  it('paddles: left Ctrl, [, Z or comma for dit; right Ctrl, ], X or full stop for dah', () => {
    for (const code of ['ControlLeft', 'BracketLeft', 'KeyZ', 'Comma']) expect(paddleOf(code)).toBe('dit');
    for (const code of ['ControlRight', 'BracketRight', 'KeyX', 'Period']) expect(paddleOf(code)).toBe('dah');
    for (const code of ['Space', 'KeyA', 'ShiftRight']) expect(paddleOf(code)).toBeNull();
  });

  it('only the Ctrl keys count as Ctrl', () => {
    expect(isCtrlKey('ControlLeft')).toBe(true);
    expect(isCtrlKey('ControlRight')).toBe(true);
    expect(isCtrlKey('MetaLeft')).toBe(false);
  });
});
