#!/usr/bin/env node
// A stand-in for `claude -p` in the runner self-test. It reads a ```fake block in the task text:
//   write <path> <text...>     write a file
//   sleep-once <s> <marker>    sleep the first time only (the marker file records it)
//   status <done|question|partial>
//   question <text>
//   nocommit                   leave the changes uncommitted
// The critic always passes, unless the task text has "critic-fail".
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const prompt = process.argv[process.argv.indexOf('-p') + 1] ?? '';
const usage = { modelUsage: { fake: { inputTokens: 1000, outputTokens: 100, cacheReadInputTokens: 0, cacheCreationInputTokens: 0 } } };
const reply = (text) => process.stdout.write(JSON.stringify({ type: 'result', subtype: 'success', is_error: false, result: text, ...usage }));

if (prompt.startsWith('ROLE: critic')) {
  reply(prompt.includes('critic-fail') ? 'Looked.\nVERDICT: FAIL - fake critic says no' : 'Looked.\nVERDICT: PASS');
  process.exit(0);
}

const block = /```fake\n([\s\S]*?)```/.exec(prompt)?.[1] ?? '';
let status = 'done';
let question = 'none';
let commit = true;
const written = [];
for (const line of block.split('\n').map((l) => l.trim()).filter(Boolean)) {
  const [cmd, ...rest] = line.split(' ');
  if (cmd === 'write') {
    const [path, ...text] = rest;
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `${text.join(' ')}\n`);
    written.push(path);
  } else if (cmd === 'sleep-once') {
    const [seconds, marker] = rest;
    if (!existsSync(marker)) {
      writeFileSync(marker, 'slept');
      execFileSync('sleep', [seconds]);
    }
  } else if (cmd === 'status') status = rest[0];
  else if (cmd === 'question') question = rest.join(' ');
  else if (cmd === 'nocommit') commit = false;
}
if (commit && written.length > 0) {
  execFileSync('git', ['add', '--', ...written]);
  execFileSync('git', ['commit', '-q', '-m', 'fake builder commit']);
}
reply(`Work done.\n\nSTATUS: ${status}\nRUNS: none\nFILES: ${written.join(', ') || 'none'}\nMETRICS: none\nQUESTIONS: ${question}\nOPEN: none\nLEAD-REQUESTS: none\n`);
