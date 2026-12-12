# Snapshot Env Diff

A small CLI for comparing the **recorded environment** behind two Playwright screenshots. It answers “What differed between these runs?” before you change a snapshot or adjust a tolerance. It does not compare the image pixels, prove a root cause, or certify that the environments are identical.

## Open the example without installing anything

Open `demo/snapshot-env-diff.html` in a browser. The paired PNGs are embedded, so it works offline. The same 640 × 360 CSS-pixel fixture was loaded twice under Chromium 158.0.8127.0 / Playwright 1.57.0 on Linux. Only configured DPR changed, from 1 to 2. PNG dimensions changed from **640 × 360** to **1280 × 720** device pixels. No other recorded fields changed. Included JSON and PNGs came from the same run.

## Compare

Node.js 22.18+ (verified with Node.js 24.24.0). The CLI itself has no runtime package dependencies.

```sh
node src/cli.ts demo/baseline.json demo/current.json
node src/cli.ts --json demo/baseline.json demo/current.json
node src/cli.ts --fail-on-change demo/baseline.json demo/current.json
```

Exit codes: `0` for successful comparison by default (including differences), `1` for differences **only** with `--fail-on-change`, `2` for input or usage errors. Use the direct Node command for clean JSON stdout. Use an extra `--` before dash-prefixed filenames.

Both inputs must be UTF-8 regular JSON files, up to 64 KiB each. The version-1 fields are shown in `demo/baseline.json`; `screenshot` is optional and its absence is reported separately from a measured dimension. Unknown fields and incompatible versions are errors rather than silently ignored. Capture files need no URL, page content, cookies, or credentials.

## Reproduce the two captures

```sh
npm ci
npx playwright install chromium
npm run demo -- demo-replay
npm run typecheck
npm test
npm run test:browser
```

The demo writes six named files into the specified output directory. Use a fresh directory to retain earlier results. If installing Playwright's browser is impractical, `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` can point to an existing compatible Chromium. Reproduction may produce different pixels when fonts or browser build differ.

For an existing Playwright project, the exported `captureViewport(page)` helper in `src/capture.ts` returns the metadata and viewport PNG. Run it at a stable point in an **owned test fixture**, after your app and fonts are ready, and save it under each comparable run:

```ts
const { png, capture } = await captureViewport(page);
await writeFile('run.png', png);
await writeFile('run.json', JSON.stringify(capture, null, 2));
```

The helper captures PNGs at device scale. The OS is the **collector's** OS, so for a remote browser it must not be interpreted as the remote browser host's OS. Treat screenshots as potentially sensitive if you adapt this to a non-synthetic page. This MVP captures a desktop viewport; it does not enumerate installed fonts, infer causes, or measure render drift when all recorded fields are the same.

## Verified

- TypeScript strict type check.
- 14 core/CLI tests including invalid JSON, strict schema, unsupported versions, optional PNG metadata, oversized files and CLI exit codes.
- 2 browser tests in Chromium: controlled DPR comparison, plus an offline 320px preview with embedded screenshots, console-error check and keyboard expansion.
- Firefox, WebKit and native Windows were not run.
