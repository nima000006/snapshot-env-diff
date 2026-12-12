import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { compare, type Capture } from '../src/compare.ts';
import { takePair } from './take-pair.ts';

const [baseline, current] = await takePair();
const target = process.argv[2] ?? 'demo';
await mkdir(target, { recursive: true });
const out = (file: string, text: string | Buffer) => writeFile(join(target, file), text);
const report = compare(baseline.capture, current.capture);
const json = (object: unknown) => JSON.stringify(object, null, 2) + '\n';
await Promise.all([
  out('baseline.json', json(baseline.capture)),
  out('current.json', json(current.capture)),
  out('baseline.png', baseline.png),
  out('current.png', current.png),
  out('diff.json', json(report)),
  out('snapshot-env-diff.html', preview())
]);
console.log(`Generated two captures, screenshot metadata, and the offline HTML preview in ${target}.`);

function preview() {
  const h = (s: unknown) => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c] ?? c));
  const image = (label: string, card: { png:Buffer; capture:Capture }) => {
    const { capture } = card;
    return `<figure><figcaption><strong>${label}</strong><span>DPR ${capture.deviceScaleFactor} · ${capture.screenshot?.width} × ${capture.screenshot?.height} px</span></figcaption><img alt="Order summary fixture, ${label.toLowerCase()} screenshot" width="${capture.screenshot?.width}" height="${capture.screenshot?.height}" src="data:image/png;base64,${card.png.toString('base64')}"></figure>`;
  };
  return `<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Snapshot Env Diff</title>
<style>
:root{color-scheme:light}*{box-sizing:border-box}body{margin:0;background:#eff4ed;color:#142822;font:16px/1.65 Tahoma,system-ui,sans-serif}
main{max-width:980px;margin:auto;padding:clamp(16px,5vw,56px)}header{border-bottom:1px solid #bac8bb;padding-bottom:24px;margin-bottom:24px}
.eyebrow{font:700 .8rem/1.5 system-ui;letter-spacing:.12em;color:#345a47}h1{font:700 clamp(1.7rem,5vw,3rem)/1.1 system-ui;margin:.1em 0 .45em}
h2{font-size:1.15rem}p{margin:.5em 0}dl{margin:14px 0}dt{font-weight:bold}dd{margin:0}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,285px),1fr));gap:16px}
figure{margin:0;background:#fff;border-radius:14px;border:1px solid #c5d0c4;overflow:hidden}
figcaption{padding:10px 12px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-family:system-ui}
img{display:block;width:100%;height:auto}section{margin-top:24px}
table{width:100%;border-collapse:collapse;font:15px/1.5 system-ui;table-layout:fixed}td,th{padding:9px 5px;text-align:left;border-bottom:1px solid #c5d0c4;overflow-wrap:anywhere}th:first-child{width:50%}code{font-size:.92em}details{margin-top:18px}
summary{cursor:pointer;min-height:44px;padding:8px}summary:focus-visible{outline:2px solid #285944;outline-offset:3px}pre{max-width:100%;overflow:auto;background:white;border-radius:12px;padding:12px;text-align:left}
</style><main><header><div class="eyebrow" lang="en">PLAYWRIGHT · LOCAL DEMO</div>
<h1 lang="en">Snapshot Env Diff</h1><p>همان صفحهٔ نمونه، همان اندازهٔ منطقی مرورگر، دو تصویر متفاوت از نظر ابعاد پیکسلی. در این آزمایش تنها تنظیمی که عمداً تغییر کرد نسبت پیکسل دستگاه بود.</p>
<dl><dt>اندازهٔ منطقی در هر دو اجرا</dt><dd><bdi dir="ltr">${baseline.capture.viewport.width} × ${baseline.capture.viewport.height} CSS px</bdi></dd></dl></header>
<div dir="ltr" lang="en" class="grid">${image('Baseline', baseline)}${image('Current', current)}</div>
<section aria-labelledby="diff-heading"><h2 id="diff-heading">تفاوت‌های ثبت‌شده</h2>
<table dir="ltr" lang="en"><thead><tr><th scope="col">Field</th><th scope="col">Before</th><th scope="col">After</th></tr></thead><tbody>${report.changes.map(c => `<tr><th scope="row"><code>${h(c.field)}</code></th><td>${h(c.before)}</td><td>${h(c.after)}</td></tr>`).join('')}</tbody></table>
<p>در مقایسه‌های دیگر، اختلاف تنظیمات یک سرنخ است، نه اثبات علت تغییر تصویر. این ابزار پیکسل‌ها را مقایسه نمی‌کند.</p>
<details><summary>خروجی JSON</summary><pre dir="ltr" lang="en" tabindex="0">${h(json(report))}</pre></details>
</section>
</main></html>`;
}
