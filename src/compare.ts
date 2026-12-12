export type Capture = {
  schemaVersion: 1;
  playwrightVersion: string;
  browser: { name: string; version: string };
  os: { platform: string; arch: string; release: string };
  viewport: { width: number; height: number };
  deviceScaleFactor: number;
  screenshot?: { width: number; height: number };
};

export type Change = { field: string; before: string | number | null; after: string | number | null };
type RecordValue = Record<string, unknown>;

function object(input: unknown, path: string, keys: string[]) {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    throw new Error(`${path}: expected an object`);
  }
  for (const key of Object.keys(input).sort()) {
    if (!keys.includes(key)) throw new Error(`${path}: unknown field ${JSON.stringify(key)}`);
  }
  return input as RecordValue;
}

function read(o: RecordValue, key: string): unknown {
  return Object.hasOwn(o, key) ? o[key] : undefined;
}

function version(value: unknown, path: string): string {
  if (typeof value !== 'string' || value.length < 1 || value.length > 128 ||
      !/^[a-z\d][a-z\d ._:+()/-]*$/i.test(value) || value.trim() !== value) {
    throw new Error(`${path}: expected a non-empty version or identifier (max 128 characters)`);
  }
  return value;
}

function dimensions(input: unknown, path: string) {
  const o = object(input, path, ['width', 'height']);
  const size = (n: unknown, name: string) => {
    if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 1) {
      throw new Error(`${path}.${name}: expected a positive safe integer`);
    }
    return n;
  };
  return { width: size(read(o, 'width'), 'width'), height: size(read(o, 'height'), 'height') };
}

export function parseCapture(input: unknown): Capture {
  const o = object(input, 'capture', ['schemaVersion', 'playwrightVersion', 'browser', 'os', 'viewport', 'deviceScaleFactor', 'screenshot']);
  if (read(o, 'schemaVersion') !== 1) throw new Error('schemaVersion: only version 1 is supported');
  const browser = object(read(o, 'browser'), 'browser', ['name', 'version']);
  const os = object(read(o, 'os'), 'os', ['platform', 'arch', 'release']);
  const dpr = read(o, 'deviceScaleFactor');
  if (typeof dpr !== 'number' || !Number.isFinite(dpr) || dpr <= 0) {
    throw new Error('deviceScaleFactor: expected a positive finite number');
  }
  return {
    schemaVersion: 1,
    playwrightVersion: version(read(o, 'playwrightVersion'), 'playwrightVersion'),
    browser: { name: version(read(browser, 'name'), 'browser.name'), version: version(read(browser, 'version'), 'browser.version') },
    os: { platform: version(read(os, 'platform'), 'os.platform'), arch: version(read(os, 'arch'), 'os.arch'), release: version(read(os, 'release'), 'os.release') },
    viewport: dimensions(read(o, 'viewport'), 'viewport'),
    deviceScaleFactor: dpr,
    ...(Object.hasOwn(o, 'screenshot') ? { screenshot: dimensions(o.screenshot, 'screenshot') } : {})
  };
}

export function compare(before: Capture, after: Capture) {
  const fields: Record<string, (c: Capture) => Change['before']> = {
    'playwrightVersion': c => c.playwrightVersion,
    'browser.name': c => c.browser.name,
    'browser.version': c => c.browser.version,
    'os.platform': c => c.os.platform,
    'os.arch': c => c.os.arch,
    'os.release': c => c.os.release,
    'viewport.width': c => c.viewport.width,
    'viewport.height': c => c.viewport.height,
    'deviceScaleFactor': c => c.deviceScaleFactor,
    'screenshot.width': c => c.screenshot?.width ?? null,
    'screenshot.height': c => c.screenshot?.height ?? null
  };
  const changes = Object.entries(fields).flatMap(([field, read]) => {
    const a = read(before), b = read(after);
    return a === b ? [] : [{ field, before: a, after: b }];
  });
  return { schemaVersion: 1, changed: changes.length > 0, changes };
}

export function asText(report: ReturnType<typeof compare>): string {
  const value = (x: Change['before']) => x === null ? '(not captured)' : String(x);
  if (!report.changed) return 'No differences in the recorded fields.\n';
  return ['Recorded differences (baseline → current):', ...report.changes.map(c => `  ${c.field}: ${value(c.before)} → ${value(c.after)}`),
    '', 'These differences are clues, not proof of what changed the pixels.', ''].join('\n');
}
