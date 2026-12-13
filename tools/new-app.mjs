#!/usr/bin/env node
// Scaffolds a new extension in apps/ from tools/templates/app.
//   node tools/new-app.mjs prompt-dock --name "Prompt Dock" --ui sidepanel
//   node tools/new-app.mjs --dry-run            (validates the template, writes nothing)
import { parseArgs } from 'node:util';
import { relative } from 'node:path';
import { ROOT } from './lib/app-info.mjs';
import { planApp, writeApp } from './lib/scaffold.mjs';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    name: { type: 'string' },
    ui: { type: 'string', default: 'popup' },
    description: { type: 'string' },
    color: { type: 'string' },
    'dry-run': { type: 'boolean', default: false },
    help: { type: 'boolean', short: 'h', default: false },
  },
});

if (values.help) {
  console.log(`Uso: node tools/new-app.mjs <slug> [--name "Nome"] [--ui popup|sidepanel] [--description "..."] [--color #hex] [--dry-run]`);
  process.exit(0);
}

const dryRun = values['dry-run'];
const slug = positionals[0] ?? (dryRun ? 'dry-run-example' : undefined);
if (!slug) {
  console.error('Informe o slug. Ex: node tools/new-app.mjs prompt-dock --ui sidepanel');
  process.exit(1);
}

try {
  const started = performance.now();
  const plan = planApp({ slug, name: values.name, ui: values.ui, description: values.description, color: values.color });
  const all = [...plan.files.map((f) => f.rel), ...plan.icons].sort();
  if (dryRun) {
    console.log(`[dry-run] apps/${plan.slug} (${plan.ui}) — ${all.length} arquivos seriam criados:`);
    for (const f of all) console.log(`  + ${f}`);
    console.log(`[dry-run] template OK em ${Math.round(performance.now() - started)} ms. Nada foi escrito.`);
    process.exit(0);
  }
  writeApp(plan);
  console.log(`✔ apps/${plan.slug} criado (${all.length} arquivos, ${Math.round(performance.now() - started)} ms)\n`);
  console.log('Próximos passos:');
  console.log('  pnpm install');
  console.log(`  pnpm --filter ${plan.slug} dev            # Chrome com HMR`);
  console.log(`  pnpm test && pnpm typecheck`);
  console.log(`  pnpm zip:app ${plan.slug} && pnpm check:cws ${plan.slug}`);
  console.log(`\nEdite ${relative(ROOT, plan.dir)}/src/config.ts (LemonSqueezy storeId/productId/checkoutUrl) e store/listing.md.`);
} catch (err) {
  console.error(`✖ ${err.message}`);
  process.exit(1);
}
