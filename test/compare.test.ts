import test from 'node:test';
import assert from 'node:assert/strict';
import { asText, compare, parseCapture } from '../src/compare.ts';
import { pngDimensions } from '../src/capture.ts';

const valid = {
  schemaVersion: 1, playwrightVersion:'1.57.0',
  browser:{name:'chromium',version:'158.0.8127.0'},
  os:{platform:'linux',arch:'x64',release:'6.14.0-1018-aws'},
  viewport:{width:640,height:360}, deviceScaleFactor:1,
  screenshot:{width:640,height:360}
};
const base = parseCapture(valid);

test('valid capture matches regardless of JSON key order', () => {
  const reOrdered = parseCapture(Object.fromEntries(Object.entries(valid).reverse()));
  assert.deepEqual(compare(base, reOrdered), {schemaVersion:1, changed:false, changes:[]});
  assert.equal(asText(compare(base, reOrdered)), 'No differences in the recorded fields.\n');
});
test('reports browser, OS, viewport, DPR and PNG dimensions in stable order', () => {
  const after = parseCapture({...valid, browser:{...valid.browser,version:'159'}, os:{...valid.os,arch:'arm64'},
    viewport:{width:320,height:360}, deviceScaleFactor:2, screenshot:{width:640,height:720}});
  const report = compare(base, after);
  assert.deepEqual(report.changes.map(c => c.field), ['browser.version','os.arch','viewport.width','deviceScaleFactor','screenshot.height']);
  assert.match(asText(report), /clues, not proof/);
});
test('optional PNG dimensions are distinguished from measured dimensions', () => {
  const {screenshot, ...without} = valid;
  const report = compare(parseCapture(without), base);
  assert.deepEqual(report.changes, [
    {field:'screenshot.width', before:null, after:640},
    {field:'screenshot.height', before:null, after:360}]);
  assert.match(asText(report), /not captured/);
});
test('rejects unknown fields including nested fields and prototype keys', () => {
  assert.throws(() => parseCapture({...valid, email:'not-allowed'}), /unknown field "email"/);
  assert.throws(() => parseCapture({...valid, browser:{...valid.browser, extra:true}}), /browser: unknown field "extra"/);
  assert.throws(() => parseCapture(JSON.parse('{"__proto__":{}}')), /unknown field "__proto__"/);
});
test('rejects nonobjects, incompatible schemas, unsafe dimensions and invalid DPR', () => {
  for (const value of [null, [], 5]) assert.throws(() => parseCapture(value), /expected an object/);
  assert.throws(() => parseCapture({...valid,schemaVersion:9}), /only version 1/);
  for (const width of [0, -1, 0.1, '12', Number.MAX_SAFE_INTEGER+1]) {
    assert.throws(() => parseCapture({...valid,viewport:{width,height:360}}), /positive safe integer/);
  }
  for (const dpr of [0, -1, Infinity, NaN, '2', null]) {
    assert.throws(() => parseCapture({...valid,deviceScaleFactor:dpr}), /positive finite number/);
  }
  assert.equal(parseCapture({...valid,deviceScaleFactor:1.25}).deviceScaleFactor, 1.25);
});
test('rejects terminal escapes, missing fields and null screenshot', () => {
  assert.throws(() => parseCapture({...valid, playwrightVersion:'1\x1b[2J'}), /expected a non-empty/);
  assert.throws(() => parseCapture({...valid, browser:{name:'chromium'}}), /browser.version/);
  assert.throws(() => parseCapture({...valid, screenshot:null}), /expected an object/);
});
test('reads PNG IHDR metadata and rejects invalid header bytes and dimensions', () => {
  const header = Buffer.alloc(33);
  Buffer.from([137,80,78,71,13,10,26,10]).copy(header);
  header.writeUInt32BE(13,8);
  header.write('IHDR',12);
  header.writeUInt32BE(640,16);
  header.writeUInt32BE(360,20);
  assert.deepEqual(pngDimensions(header), {width:640,height:360});
  assert.throws(() => pngDimensions(header.subarray(0,24)), /PNG/);
  header.writeUInt32BE(0,16);
  assert.throws(() => pngDimensions(header), /out of range/);
});
