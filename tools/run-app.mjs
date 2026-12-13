#!/usr/bin/env node
// pnpm build:app <app> / pnpm zip:app <app> → runs the app's own script via pnpm --filter.
import { spawnSync } from 'node:child_process';
import { readPackageJson, resolveApp } from './lib/app-info.mjs';

const [script, query, ...rest] = process.argv.slice(2);
try {
  const app = resolveApp(query);
  const { name } = readPackageJson(app.dir);
  const result = spawnSync('pnpm', ['--filter', name, script, ...rest], { stdio: 'inherit', shell: process.platform === 'win32' });
  process.exit(result.status ?? 1);
} catch (err) {
  console.error(`✖ ${err.message}`);
  process.exit(1);
}
