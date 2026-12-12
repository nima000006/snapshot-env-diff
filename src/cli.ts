import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import { TextDecoder } from 'node:util';
import { asText, compare, parseCapture } from './compare.ts';

const usage = 'Usage: npm run compare -- [--json] [--fail-on-change] <baseline.json> <current.json>\n';
const maxBytes = 64 * 1024;

async function load(path: string, label: string) {
  try {
    const file = await open(path, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0));
    try {
      const info = await file.stat();
      if (!info.isFile()) throw new Error('expected a regular file');
      const buffer = Buffer.alloc(maxBytes + 1);
      let offset = 0;
      while (offset < buffer.length) {
        const { bytesRead } = await file.read(buffer, offset, buffer.length - offset, offset);
        if (!bytesRead) break;
        offset += bytesRead;
      }
      if (offset > maxBytes) throw new Error('capture exceeds 64 KiB');
      const content = new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, offset));
      let input;
      try { input = JSON.parse(content); } catch { throw new Error('invalid JSON'); }
      return parseCapture(input);
    } finally { await file.close(); }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`${label} ${JSON.stringify(path)}: ${message}`);
  }
}

async function main(args: string[]) {
  if (args.length === 1 && (args[0] === '--help' || args[0] === '-h')) {
    process.stdout.write(usage);
    return;
  }
  const flags = new Set<string>();
  const files: string[] = [];
  let positionalOnly = false;
  for (const arg of args) {
    if (!positionalOnly && arg === '--') { positionalOnly = true; continue; }
    if (!positionalOnly && arg.startsWith('-')) {
      if (!['--json', '--fail-on-change'].includes(arg) || flags.has(arg)) throw new Error(`unrecognized or repeated option ${JSON.stringify(arg)}\n${usage.trimEnd()}`);
      flags.add(arg);
    } else files.push(arg);
  }
  if (files.length !== 2) throw new Error(usage.trimEnd());
  const report = compare(await load(files[0], 'baseline'), await load(files[1], 'current'));
  process.stdout.write(flags.has('--json') ? JSON.stringify(report, null, 2) + '\n' : asText(report));
  if (report.changed && flags.has('--fail-on-change')) process.exitCode = 1;
}

main(process.argv.slice(2)).catch(error => {
  process.stderr.write(`snapshot-env-diff: ${error.message}\n`);
  process.exitCode = 2;
});
