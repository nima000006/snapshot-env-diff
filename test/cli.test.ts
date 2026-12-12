import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../src/cli.ts', import.meta.url));
const dir = mkdtempSync(join(tmpdir(), 'sed-cli-test-'));
test.after(() => rmSync(dir,{recursive:true,force:true}));
function write(name:string, value:unknown) {
  const path = join(dir,name);
  writeFileSync(path, Buffer.isBuffer(value) ? value : JSON.stringify(value));
  return path;
}
const sample = {schemaVersion:1, playwrightVersion:'1.57.0', browser:{name:'chromium',version:'158.0.8127.0'},
  os:{platform:'linux',arch:'x64',release:'6.14.0-1018-aws'}, viewport:{width:640,height:360}, deviceScaleFactor:1};
const base=write('reference one.json',sample);
const cur=write('comparison.json',{...sample,deviceScaleFactor:2});
function run(...args:string[]) {
  const result=spawnSync(process.execPath,[cli,...args],{encoding:'utf8',timeout:5000});
  assert.ifError(result.error);
  return result;
}
test('CLI output is readable and returns zero for a difference by default',()=>{
  const result=run(base,cur);
  assert.equal(result.status,0);
  assert.equal(result.stderr,'');
  assert.match(result.stdout, /deviceScaleFactor: 1 → 2/);
});
test('CLI emits valid machine-readable JSON without extra output',()=>{
  const result=run('--json',base,cur);
  assert.equal(result.status,0);
  assert.deepEqual(JSON.parse(result.stdout),{schemaVersion:1,changed:true,changes:[{field:'deviceScaleFactor',before:1,after:2}]});
});
test('CLI exit 1 is opt-in and unchanged exits zero',()=>{
  assert.equal(run('--fail-on-change',base,cur).status,1);
  assert.equal(run('--fail-on-change',base,base).status,0);
});
test('help, usage error and invalid options are not ambiguous',()=>{
  assert.equal(run('--help').status,0);
  assert.match(run('--help').stdout,/Usage:/);
  assert.equal(run(base).status,2);
  assert.equal(run('--what',base,cur).status,2);
  assert.equal(run('--json','--json',base,cur).status,2);
});
test('labels malformed or missing inputs and puts diagnostics on stderr only',()=>{
  const broken=write('broken.json',Buffer.from('{oops'));
  const invalid=run(base,broken);
  assert.equal(invalid.status,2);
  assert.equal(invalid.stdout,'');
  assert.match(invalid.stderr, /current .*invalid JSON/);
  assert.match(run(join(dir,'not-there.json'),cur).stderr,/baseline .*ENOENT/);
});
test('rejects oversized, non-UTF8 and non-file inputs',()=>{
  assert.match(run(write('big.json',Buffer.alloc(64*1024+1, 32)),cur).stderr,/64 KiB/);
  assert.equal(run(write('badencoding.json',Buffer.from([0xff])),cur).status,2);
  assert.match(run(dir,cur).stderr,/regular file/);
});
test('dash-prefixed names work after flag terminator', () => {
  write('-before.json', sample);
  const result = spawnSync(process.execPath,[cli,'--','-before.json','comparison.json'],{cwd:dir,encoding:'utf8',timeout:5000});
  assert.ifError(result.error);
  assert.equal(result.status,0);
});
