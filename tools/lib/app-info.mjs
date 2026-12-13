import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

export function listApps(root = ROOT) {
  const appsDir = join(root, 'apps');
  if (!existsSync(appsDir)) return [];
  return readdirSync(appsDir)
    .filter((d) => /^\d{2}-[a-z0-9-]+$/.test(d) && statSync(join(appsDir, d)).isDirectory())
    .sort();
}

/** Accepts "01-privacy-blur", "privacy-blur", "01" or a path. */
export function resolveApp(query, root = ROOT) {
  if (!query) throw new Error('Informe o app, ex: 01-privacy-blur');
  const asPath = resolve(query);
  if (existsSync(join(asPath, 'wxt.config.ts'))) return { dir: asPath, slug: asPath.split(/[\\/]/).pop() };
  const apps = listApps(root);
  const match = apps.find((a) => a === query) ?? apps.find((a) => a.slice(3) === query) ?? apps.find((a) => a.startsWith(`${query}-`));
  if (!match) throw new Error(`App "${query}" não encontrado em apps/ (disponíveis: ${apps.join(', ') || 'nenhum'})`);
  return { dir: join(root, 'apps', match), slug: match };
}

function stringArray(source, key) {
  const m = source.match(new RegExp(`\\b${key}\\s*:\\s*\\[([^\\]]*)\\]`));
  if (!m) return [];
  return [...m[1].matchAll(/['"`]([^'"`]+)['"`]/g)].map((x) => x[1]);
}

function stringValue(source, key) {
  return source.match(new RegExp(`\\b${key}\\s*:\\s*['"\`]([^'"\`]+)['"\`]`))?.[1];
}

/**
 * Permissions and metadata of an app. Prefers the built manifest (`.output/chrome-mv3/manifest.json`,
 * which includes what WXT adds automatically, e.g. `sidePanel`); falls back to statically reading
 * `wxt.config.ts` (string-literal arrays only, which is the factory convention).
 */
export function readManifestInfo(appDir) {
  const built = join(appDir, '.output', 'chrome-mv3', 'manifest.json');
  if (existsSync(built)) {
    const m = JSON.parse(readFileSync(built, 'utf8'));
    return {
      source: 'build',
      manifestVersion: m.manifest_version,
      name: m.name,
      defaultLocale: m.default_locale,
      permissions: m.permissions ?? [],
      optionalPermissions: m.optional_permissions ?? [],
      hostPermissions: m.host_permissions ?? [],
      optionalHostPermissions: m.optional_host_permissions ?? [],
      contentScriptMatches: (m.content_scripts ?? []).flatMap((c) => c.matches ?? []),
      hasSidePanel: Boolean(m.side_panel),
      hasPopup: Boolean(m.action?.default_popup),
    };
  }
  const configPath = join(appDir, 'wxt.config.ts');
  if (!existsSync(configPath)) throw new Error(`wxt.config.ts não encontrado em ${appDir}`);
  const src = readFileSync(configPath, 'utf8');
  const hasSidePanel = existsSync(join(appDir, 'entrypoints', 'sidepanel'));
  const permissions = stringArray(src, 'permissions');
  if (hasSidePanel && !permissions.includes('sidePanel')) permissions.push('sidePanel');
  return {
    source: 'config',
    manifestVersion: 3,
    name: stringValue(src, 'name'),
    defaultLocale: stringValue(src, 'default_locale'),
    permissions,
    optionalPermissions: stringArray(src, 'optional_permissions'),
    hostPermissions: stringArray(src, 'host_permissions'),
    optionalHostPermissions: stringArray(src, 'optional_host_permissions'),
    contentScriptMatches: [],
    hasSidePanel,
    hasPopup: existsSync(join(appDir, 'entrypoints', 'popup')),
  };
}

/** Parses `store/listing.md`: YAML-like front matter + `## Heading` sections. */
export function readListing(appDir) {
  const path = join(appDir, 'store', 'listing.md');
  if (!existsSync(path)) return null;
  const text = readFileSync(path, 'utf8');
  const fields = {};
  const fm = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (fm) {
    for (const line of fm[1].split(/\r?\n/)) {
      const m = line.match(/^([a-z_]+)\s*:\s*(.*)$/i);
      if (m) fields[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
    }
  }
  const sections = {};
  const body = fm ? text.slice(fm[0].length) : text;
  for (const part of body.split(/^## /m).slice(1)) {
    const [heading, ...rest] = part.split(/\r?\n/);
    sections[heading.trim().toLowerCase()] = rest.join('\n').trim();
  }
  return { path, text, fields, sections };
}

/** Reads `name`/`description` from `public/_locales/<locale>/messages.json` if the manifest uses __MSG_*__. */
export function resolveLocalized(appDir, value, locale = 'en') {
  const m = value?.match(/^__MSG_(\w+)__$/);
  if (!m) return value;
  const file = join(appDir, 'public', '_locales', locale, 'messages.json');
  if (!existsSync(file)) return value;
  const messages = JSON.parse(readFileSync(file, 'utf8'));
  const entry = Object.entries(messages).find(([k]) => k.toLowerCase() === m[1].toLowerCase());
  return entry?.[1]?.message ?? value;
}

export function readPackageJson(appDir) {
  return JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8'));
}
