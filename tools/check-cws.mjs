#!/usr/bin/env node
// Pre-upload auditor for the Chrome Web Store.
//   node tools/check-cws.mjs 01-privacy-blur [--require-zip] [--json]
import { parseArgs } from 'node:util';
import { resolveApp } from './lib/app-info.mjs';
import { auditApp } from './lib/cws-checks.mjs';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { 'require-zip': { type: 'boolean', default: false }, json: { type: 'boolean', default: false }, zip: { type: 'string' } },
});

try {
  const app = resolveApp(positionals[0]);
  const report = auditApp(app.dir, { requireZip: values['require-zip'], zipPath: values.zip });
  if (values.json) {
    console.log(JSON.stringify({ app: app.slug, ...report }, null, 2));
  } else {
    console.log(`Auditoria CWS — ${app.slug}\n`);
    for (const p of report.passed) console.log(`  ✔ ${p}`);
    for (const w of report.warnings) console.log(`  ⚠ ${w}`);
    for (const e of report.errors) console.log(`  ✖ ${e}`);
    console.log(
      report.errors.length
        ? `\n✖ ${report.errors.length} erro(s) crítico(s): não envie para a Chrome Web Store.`
        : `\n✔ Pronto para upload${report.warnings.length ? ` (${report.warnings.length} aviso(s))` : ''}.`,
    );
  }
  process.exit(report.errors.length ? 1 : 0);
} catch (err) {
  console.error(`✖ ${err.message}`);
  process.exit(1);
}
