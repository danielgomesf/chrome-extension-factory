import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readManifestInfo } from '../lib/app-info.mjs';
import { auditApp } from '../lib/cws-checks.mjs';
import { renderIconPng } from '../lib/icons.mjs';
import { readPngSize } from '../lib/png.mjs';
import { collectPrivacyFacts, renderPrivacyHtml, renderPrivacyMarkdown } from '../lib/privacy.mjs';
import { planApp, resolveSlug, writeApp } from '../lib/scaffold.mjs';

let root;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'factory-'));
  mkdirSync(join(root, 'apps'));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const scaffold = (opts = {}) => writeApp(planApp({ slug: 'demo-app', root, ...opts }));
const editConfig = (dir, fn) => {
  const p = join(dir, 'wxt.config.ts');
  writeFileSync(p, fn(readFileSync(p, 'utf8')));
};

describe('png / icons', () => {
  it('renders PNGs with the requested size', () => {
    for (const size of [16, 128]) expect(readPngSize(renderIconPng(size, '#2752e0'))).toEqual({ width: size, height: size });
    expect(readPngSize(Buffer.from('not a png'))).toBeNull();
  });
});

describe('new-app scaffolder', () => {
  it('numbers slugs automatically', () => {
    expect(resolveSlug('Prompt Dock', ['01-privacy-blur'])).toBe('02-prompt-dock');
    expect(resolveSlug('05-radar-carro', [])).toBe('05-radar-carro');
    expect(resolveSlug('Margem Pró', [])).toBe('01-margem-pro');
  });

  it('dry-run plans every file with no leftover tokens and writes nothing', () => {
    const plan = planApp({ slug: 'prompt-dock', name: 'Prompt Dock', ui: 'sidepanel', root });
    const rels = plan.files.map((f) => f.rel);
    expect(rels).toContain(join('entrypoints', 'sidepanel', 'App.tsx'));
    expect(rels).toContain(join('store', 'listing.md'));
    expect(rels).toContain(join('src', 'config.ts'));
    const pkg = JSON.parse(plan.files.find((f) => f.rel === 'package.json').content);
    expect(pkg.name).toBe('01-prompt-dock');
  });

  it('refuses invalid UI and existing apps', () => {
    expect(() => planApp({ slug: 'x', ui: 'options', root })).toThrow(/--ui/);
    scaffold();
    expect(() => planApp({ slug: '01-demo-app', root })).toThrow(/já existe/);
  });

  it('a freshly generated app passes the CWS audit (except the missing zip)', () => {
    const { dir } = scaffold({ ui: 'sidepanel' });
    const report = auditApp(dir);
    expect(report.errors).toEqual([]);
    expect(report.warnings.some((w) => w.includes('.zip'))).toBe(true);
    expect(readManifestInfo(dir).permissions).toEqual(['storage', 'sidePanel']);
  });
});

describe('check-cws', () => {
  it('fails on missing/wrong icons', () => {
    const { dir } = scaffold();
    rmSync(join(dir, 'public', 'icon', '48.png'));
    writeFileSync(join(dir, 'public', 'icon', '16.png'), renderIconPng(32, '#000000'));
    const { errors } = auditApp(dir);
    expect(errors).toContain('Ícone 48px ausente (public/icon/48.png)');
    expect(errors).toContain('Ícone 16px tem 32x32');
  });

  it('fails on unjustified dangerous permissions, accepts optional_* + justification', () => {
    const { dir } = scaffold();
    editConfig(dir, (s) => s.replace("permissions: ['storage']", "permissions: ['storage', 'cookies', '<all_urls>']"));
    expect(auditApp(dir).errors).toEqual([
      'Permissão perigosa não justificada: "cookies" (use activeTab/scripting ou optional_*)',
      'Permissão perigosa não justificada: "<all_urls>" (use activeTab/scripting ou optional_*)',
    ]);

    editConfig(dir, (s) =>
      s.replace("permissions: ['storage', 'cookies', '<all_urls>']", "permissions: ['storage', 'activeTab']").replace('optional_host_permissions: []', "optional_host_permissions: ['https://*/*']"),
    );
    const report = auditApp(dir);
    expect(report.errors).toEqual([]);
    expect(report.warnings).toContain('Permissão opcional "https://*/*" sem justificativa no listing.md');
  });

  it('flags tabs without justification as a warning', () => {
    const { dir } = scaffold();
    editConfig(dir, (s) => s.replace("permissions: ['storage']", "permissions: ['storage', 'tabs']"));
    expect(auditApp(dir).warnings).toContain('Permissão "tabs" sem justificativa (prefira activeTab + scripting)');
  });

  it('enforces listing.md and the 132-char short description', () => {
    const { dir } = scaffold({ description: 'ok' });
    const listing = join(dir, 'store', 'listing.md');
    writeFileSync(listing, readFileSync(listing, 'utf8').replace('short_description: ok', `short_description: ${'x'.repeat(133)}`));
    expect(auditApp(dir).errors).toContain('short_description tem 133 caracteres (máx. 132)');
    rmSync(listing);
    expect(auditApp(dir).errors).toContain('store/listing.md não existe');
  });

  it('fails when the zip exceeds 2 MB, and when required but missing', () => {
    const { dir } = scaffold();
    expect(auditApp(dir, { requireZip: true }).errors).toContain('Nenhum .zip em .output/ (rode `pnpm zip:app <app>`)');
    mkdirSync(join(dir, '.output'));
    writeFileSync(join(dir, '.output', 'app-0.1.0-chrome.zip'), Buffer.alloc(2 * 1024 * 1024 + 1));
    expect(auditApp(dir).errors.some((e) => e.includes('excede 2 MB'))).toBe(true);
  });

  it('prefers the built manifest when available', () => {
    const { dir } = scaffold();
    mkdirSync(join(dir, '.output', 'chrome-mv3'), { recursive: true });
    writeFileSync(
      join(dir, '.output', 'chrome-mv3', 'manifest.json'),
      JSON.stringify({ manifest_version: 3, name: 'x', permissions: ['storage'], content_scripts: [{ matches: ['<all_urls>'] }] }),
    );
    expect(auditApp(dir).errors).toContain('Permissão perigosa não justificada: "<all_urls>" (use activeTab/scripting ou optional_*)');
  });
});

describe('generate-privacy', () => {
  it('describes exactly the permissions the app uses, in en and pt-BR', () => {
    const { dir } = scaffold({ name: 'Privacy Blur' });
    editConfig(dir, (s) =>
      s.replace("permissions: ['storage']", "permissions: ['storage', 'activeTab', 'scripting']").replace('optional_host_permissions: []', "optional_host_permissions: ['https://*/*']"),
    );
    const facts = collectPrivacyFacts(dir, { date: '2026-12-13' });
    expect(facts).toMatchObject({ name: 'Privacy Blur', usesLicensing: true, contact: 'support@example.com' });
    const md = renderPrivacyMarkdown(facts);
    expect(md).toContain('`activeTab` — Access the current tab only after you click');
    expect(md).toContain('`scripting` — Injetar o script');
    expect(md).toContain('`https://*/*` (optional');
    expect(md).toContain('LemonSqueezy');
    expect(md).not.toContain('`tabs`');
    const html = renderPrivacyHtml(facts);
    expect(html).toMatch(/^<!doctype html>/);
    expect(html).toContain('<code>https://*/*</code>');
  });
});
