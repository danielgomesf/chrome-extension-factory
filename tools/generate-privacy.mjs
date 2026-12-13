#!/usr/bin/env node
// Generates a privacy policy (en + pt-BR) consistent with the app's permissions.
// Output: docs/privacy/<app>/index.html (+ privacy.md), ready for GitHub Pages.
//   node tools/generate-privacy.mjs 01-privacy-blur [--contact you@mail.com] [--stdout]
import { relative } from 'node:path';
import { parseArgs } from 'node:util';
import { resolveApp, ROOT } from './lib/app-info.mjs';
import { collectPrivacyFacts, renderPrivacyMarkdown, writePrivacyPolicy } from './lib/privacy.mjs';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { contact: { type: 'string' }, name: { type: 'string' }, stdout: { type: 'boolean', default: false } },
});

try {
  const app = resolveApp(positionals[0]);
  const facts = collectPrivacyFacts(app.dir, { contact: values.contact, name: values.name });
  if (values.stdout) {
    console.log(renderPrivacyMarkdown(facts));
    process.exit(0);
  }
  const out = writePrivacyPolicy(ROOT, app.slug, facts);
  console.log(`✔ Política gerada para ${facts.name}`);
  console.log(`  ${relative(ROOT, out.html)}\n  ${relative(ROOT, out.md)}`);
  console.log(`  Permissões cobertas: ${[...facts.permissions, ...facts.optionalPermissions, ...facts.hostPermissions].join(', ') || 'nenhuma'}`);
  if (!facts.contact) console.log('  ⚠ Sem e-mail de contato: defina APP.supportEmail em src/config.ts ou use --contact');
  console.log(`  GitHub Pages: https://<usuario>.github.io/<repo>/privacy/${app.slug}/`);
} catch (err) {
  console.error(`✖ ${err.message}`);
  process.exit(1);
}
