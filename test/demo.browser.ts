import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { pngDimensions } from '../src/capture.ts';

const temp = mkdtempSync(join(tmpdir(),'sed-browser-test-'));
test.after(() => rmSync(temp,{recursive:true,force:true}));
function run(file: string, ...args: string[]) {
  const result = spawnSync(process.execPath,[fileURLToPath(new URL(file,import.meta.url)), ...args], {encoding:'utf8',timeout:30000});
  assert.ifError(result.error);
  assert.equal(result.status,0,result.stderr);
  return result.stdout;
}
let report: { changed: boolean; changes: { field:string; before:number; after:number }[] };
test('real Chromium fixture changes DPR and physical PNG dimensions only', () => {
  run('../scripts/demo.ts',temp);
  const png = (side:string) => readFileSync(join(temp,`${side}.png`));
  assert.deepEqual(pngDimensions(png('baseline')),{width:640,height:360});
  assert.deepEqual(pngDimensions(png('current')),{width:1280,height:720});
  const text = run('../src/cli.ts','--json',join(temp,'baseline.json'),join(temp,'current.json'));
  report = JSON.parse(text);
  assert.deepEqual(report.changes,[
    {field:'deviceScaleFactor',before:1,after:2},
    {field:'screenshot.width',before:640,after:1280},
    {field:'screenshot.height',before:360,after:720}
  ]);
});
test('saved HTML opens offline at 320px with both real images and keyboard-expandable JSON', async () => {
  const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH});
  try {
    const context = await browser.newContext({offline:true,viewport:{width:320,height:740}});
    const page = await context.newPage();
    const errors: string[] = [];
    const net: string[] = [];
    page.on('pageerror',e=>errors.push(String(e)));
    page.on('request',r=>{if (/^https?:/i.test(r.url())) net.push(r.url());});
    await page.goto(pathToFileURL(join(temp,'snapshot-env-diff.html')).href);
    assert.equal(await page.title(),'Snapshot Env Diff');
    const images = await page.locator('img').evaluateAll(nodes=>nodes.map(node=>[(node as HTMLImageElement).naturalWidth,(node as HTMLImageElement).naturalHeight]));
    assert.deepEqual(images,[[640,360],[1280,720]]);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth));
    await page.keyboard.press('Tab');
    assert.equal(await page.locator('summary').evaluate(el=>el === document.activeElement),true);
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('details').evaluate(el=>(el as HTMLDetailsElement).open),true);
    assert.deepEqual(JSON.parse(await page.locator('pre').innerText()), report);
    assert.deepEqual(errors,[]);
    assert.deepEqual(net,[]);
  } finally { await browser.close(); }
});
