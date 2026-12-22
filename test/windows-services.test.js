import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { winLauncher, winTaskArgs } from '../src/services.js';

test('Windows launcher escapes % and quotes paths with spaces', () => {
  const text = winLauncher(['C:\\Program Files\\nodejs\\node.exe', 'a%b.js'], 'C:\\logs\\x.log', { KEY: '50%' });
  assert.deepEqual(text.split('\r\n'), [
    '@echo off',
    'chcp 65001 >nul',
    'set "KEY=50%%"',
    '"C:\\Program Files\\nodejs\\node.exe" a%%b.js >> C:\\logs\\x.log 2>&1',
    '',
  ]);
});

// Runs the exact command line Task Scheduler gets, from awkward directories.
for (const dir of ['plain', 'with space', 'Привет', 'Привет мир 100%']) {
  test(`Windows launcher starts through conhost from "${dir}"`, { skip: process.platform !== 'win32' }, async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-stack-win-'));
    try {
      const root = path.join(tmp, dir);
      fs.mkdirSync(root);
      const script = path.join(root, 'app.js');
      const log = path.join(root, 'app.log');
      const launcher = path.join(root, 'app.cmd');
      fs.writeFileSync(script, 'console.log(`${process.env.KEY}|${process.argv[2]}`);');
      fs.writeFileSync(launcher, winLauncher([process.execPath, script, 'two words'], log, { KEY: root }));
      // Headless conhost kills its child as soon as stdin closes, so keep it open.
      const child = spawn('conhost.exe', [winTaskArgs(launcher)], {
        windowsVerbatimArguments: true, stdio: ['pipe', 'ignore', 'ignore'], timeout: 20_000,
      });
      await once(child, 'exit');
      assert.equal(fs.readFileSync(log, 'utf8').trim(), `${root}|two words`);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
}
