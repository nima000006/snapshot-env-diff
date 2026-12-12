import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { captureViewport } from '../src/capture.ts';

export const viewport = { width: 640, height: 360 };

export async function takePair() {
  const fixture = await readFile(new URL('../fixtures/viewport.html', import.meta.url), 'utf8');
  const browser = await chromium.launch({
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {})
  });
  const shots: Awaited<ReturnType<typeof captureViewport>>[] = [];
  try {
    for (const deviceScaleFactor of [1, 2]) {
      const context = await browser.newContext({ viewport, deviceScaleFactor, locale: 'en-US', timezoneId: 'UTC', colorScheme: 'light', reducedMotion: 'reduce' });
      try {
        await context.route('**/*', route => route.abort());
        const page = await context.newPage();
        await page.setContent(fixture);
        await page.evaluate(() => document.fonts.ready.then(() => undefined));
        shots.push(await captureViewport(page));
      } finally { await context.close(); }
    }
    return [shots[0], shots[1]] as const;
  } finally { await browser.close(); }
}
