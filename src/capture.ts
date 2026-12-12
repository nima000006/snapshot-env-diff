import { arch, platform, release } from 'node:os';
import { createRequire } from 'node:module';
import type { Page } from 'playwright';
import { parseCapture } from './compare.ts';

const require = createRequire(import.meta.url);
const playwrightVersion: string = require('playwright/package.json').version;

export function pngDimensions(bytes: Buffer) {
  const magic = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (bytes.length < 33 || !bytes.subarray(0, 8).equals(magic) ||
      bytes.readUInt32BE(8) !== 13 || bytes.toString('ascii', 12, 16) !== 'IHDR') {
    throw new Error('Expected a PNG with an IHDR header');
  }
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  if (!width || !height || width > 0x7fff_ffff || height > 0x7fff_ffff) {
    throw new Error('PNG dimensions are out of range');
  }
  return { width, height };
}

/** Capture a stable desktop viewport. os describes the collector, not a remote browser host. */
export async function captureViewport(page: Page) {
  const browser = page.context().browser();
  if (!browser) throw new Error('A Playwright browser is required for a versioned capture');
  const metrics = () => page.evaluate(() => ({
    viewport: { width: window.innerWidth, height: window.innerHeight },
    deviceScaleFactor: window.devicePixelRatio
  }));
  const before = await metrics();
  const png = await page.screenshot({ type: 'png', scale: 'device', animations: 'disabled', caret: 'hide' });
  const after = await metrics();
  if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error('Viewport or pixel ratio changed during capture');
  return {
    png,
    capture: parseCapture({
      schemaVersion: 1,
      playwrightVersion,
      browser: { name: browser.browserType().name(), version: browser.version() },
      os: { platform: platform(), arch: arch(), release: release() },
      ...before,
      screenshot: pngDimensions(png)
    })
  };
}
