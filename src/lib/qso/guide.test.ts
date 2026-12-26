import { describe, expect, it } from 'vitest';
import { FORMATS, QsoBot } from './bot';
import { guideFor } from './guide';

describe('what to send in each format', () => {
  const people = [
    { call: '9V1NE', name: 'AMON', qth: 'SINGAPORE', state: '', skcc: '' },
    { call: 'G4ABC', name: 'ANN', qth: 'LEEDS', state: 'ENGLAND', skcc: '1234T' },
  ];
  for (const f of FORMATS) {
    for (const opener of ['bot', 'you'] as const) {
      for (const you of people) {
        it(`${f.name}, ${opener === 'bot' ? 'they call' : 'you call'}, ${you.call}: sending it line by line completes a contact`, () => {
          for (let seed = 1; seed <= 25; seed++) {
            const bot = new QsoBot({ format: f.id, opener, you, wpm: 15, seed });
            bot.start();
            const their = bot.stations[0].call;
            const steps = guideFor(f.id, opener, you, their);
            for (const s of steps) bot.hear(s.send);
            // A chatty station may take the sign-off a moment later, or send one more over first.
            if (!bot.completed.length) bot.hear(steps[steps.length - 1].send);
            expect(bot.completed.map((s) => s.call), `seed ${seed}: ${bot.transcript.map((t) => t.text).join(' / ')}`).toContain(their);
            expect(bot.copied.call, `seed ${seed}`).toBe(you.call);
          }
        });
      }
    }
  }
});
