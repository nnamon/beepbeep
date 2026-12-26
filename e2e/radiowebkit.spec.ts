// Independent audit of the Radio screen in WebKit (the phone project: an
// iPhone 13 in Playwright's WebKit). The radio worklet had only run in
// Chromium. The microphone is made in the page (synth.ts): one station
// sending PARIS at 20 wpm, 650 Hz.
import { test, expect, type Page } from '@playwright/test';
import { BASE, collectErrors, instrument, settings } from './probe';
import { synthMic } from './synth';

const box = (page: Page) => page.getByRole('region', { name: /^Text from the signal at \d+ Hz$/ });
function observe(description: string) {
  test.info().annotations.push({ type: 'observed', description });
  console.log(`[${test.info().title}] ${description}`);
}

test('WebKit: Radio decodes a station, and Copy and Save each say what happened', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = collectErrors(page);
  await instrument(page);
  // Which audio context, if any, refuses to start: the app's or the test's microphone.
  await page.addInitScript(() => {
    const w = window as unknown as { __log: string[] };
    w.__log = [];
    const resume = AudioContext.prototype.resume;
    AudioContext.prototype.resume = function (this: AudioContext) {
      const mine = (window as unknown as { __synthCtx?: AudioContext }).__synthCtx === this;
      const p = resume.call(this);
      p.then(
        () => w.__log.push(`${mine ? 'test' : 'app'} resume ok, ${this.state}`),
        (e: Error) => w.__log.push(`${mine ? 'test' : 'app'} resume failed: ${e.name} ${e.message}`),
      );
      return p;
    };
  });
  await synthMic(page, [{ pitch: 650, wpm: 20, text: 'PARIS PARIS PARIS PARIS', from: 0.5, until: 400, gap: 2 }]);
  await settings(page, { ...BASE, input: 'mic' });
  await page.goto('./#/radio');
  const start = page.getByRole('button', { name: 'Start' });
  await expect(start).toBeEnabled();
  await start.tap();
  const status = page.locator('p.status');
  await page.waitForTimeout(3000);
  observe(
    `3 s after Start: status "${await status.innerText()}"; Stop shown ${await page.getByRole('button', { name: 'Stop' }).isVisible()}; audio: ${JSON.stringify(await page.evaluate(() => (window as unknown as { __log: string[] }).__log))}; microphone: ${await page.evaluate(() => {
      const w = window as unknown as { __gumCalls?: number; __streams?: MediaStream[] };
      const gum = navigator.mediaDevices?.getUserMedia;
      return `test getUserMedia called ${w.__gumCalls ?? 0} times, ${w.__streams?.length ?? 0} streams, getUserMedia is ${gum && /native code/.test(String(gum)) ? "the browser's" : "the test's"}`;
    })}`,
  );
  await expect(box(page)).toContainText('PARIS PARIS', { timeout: 60_000 });
  await page.screenshot({ path: 'test-results/screens/audit-webkit-phone-listening.png' });
  await page.getByRole('button', { name: 'Copy text' }).tap();
  await expect(status).toHaveText(/^(Copied the text of the signal at \d+ Hz\.|The text could not be copied to the clipboard\. Select it manually, or use Save all signals\.)$/);
  observe(`Copy: "${await status.innerText()}"; text: "${(await box(page).innerText()).replace(/\s+/g, ' ')}"`);
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 10_000 }), page.getByRole('button', { name: 'Save' }).tap()]);
  expect(download.suggestedFilename()).toMatch(/^beepbeep-radio-.*\.txt$/);
  expect(errors).toEqual([]);
});
