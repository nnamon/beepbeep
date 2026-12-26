import { expect, it } from 'vitest';
import { buildSchedule } from '../morse/schedule';
import { whenSent } from './fields';
import { QsoBot } from './bot';

const chars = buildSchedule('K1ABC DE 9V1NE UR RST 579 579 <BT> NAME SAM SAM K', { charWpm: 20 }).chars;

it('finds each time a detail is sent, on the clock of the sound', () => {
  const rst = whenSent(chars, '579');
  const name = whenSent(chars, 'SAM');
  expect(rst).toHaveLength(2);
  expect(name).toHaveLength(2);
  expect(rst[1].end).toBeLessThan(name[0].start);
  expect(rst[0].start).toBeGreaterThan(chars[5].end);
});

it('takes whole words only, and nothing for an empty detail', () => {
  expect(whenSent(chars, 'SA')).toEqual([]);
  expect(whenSent(chars, '1ABC')).toEqual([]);
  expect(whenSent(chars, '')).toEqual([]);
});

it('a station answers the practice details', () => {
  const bot = new QsoBot({ format: 'ragchew', opener: 'bot', you: { call: 'N0CALL', name: 'SAM', qth: 'SINGAPORE', state: '', skcc: '' }, mix: 'world', wpm: 17, seed: 4 });
  bot.start();
  const call = bot.active?.call ?? '';
  const reply = bot.hear(`${call} DE N0CALL N0CALL K`);
  expect(reply.map((r) => r.text).join(' ')).toContain('N0CALL');
  expect(bot.copied.call).toBe('N0CALL');
});
