import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { readListing, readManifestInfo } from './app-info.mjs';
import { ICON_SIZES } from './icons.mjs';
import { readPngSize } from './png.mjs';

export const MAX_ZIP_BYTES = 2 * 1024 * 1024;
export const SHORT_DESCRIPTION_MAX = 132;
export const TITLE_MAX = 75;
/** Permissions that slow down / block CWS review unless clearly justified. */
export const DANGEROUS_PERMISSIONS = ['<all_urls>', 'webRequest', 'webRequestBlocking', 'history', 'cookies'];
/** Not forbidden, but the factory prefers activeTab + scripting. */
export const SENSITIVE_PERMISSIONS = ['tabs', 'downloads', 'bookmarks', 'management', 'debugger', 'clipboardRead', 'geolocation'];
const BROAD_HOST = /^(<all_urls>|\*:\/\/\*\/\*|https?:\/\/\*\/\*|\*:\/\/\*\/?)$/;

const isDangerous = (p) => DANGEROUS_PERMISSIONS.includes(p) || BROAD_HOST.test(p);

function findIcon(appDir, size) {
  const candidates = [join(appDir, 'public', 'icon', `${size}.png`), join(appDir, 'public', `icon-${size}.png`), join(appDir, 'public', `icon${size}.png`)];
  return candidates.find(existsSync);
}

export function findLatestZip(appDir) {
  const out = join(appDir, '.output');
  if (!existsSync(out)) return null;
  const zips = readdirSync(out)
    .filter((f) => f.endsWith('.zip') && !f.includes('-sources'))
    .map((f) => ({ path: join(out, f), mtime: statSync(join(out, f)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);
  return zips[0]?.path ?? null;
}

/**
 * Pre-upload audit. Returns `{ errors, warnings, passed, manifest }`; any error means "do not upload".
 * @param {string} appDir
 * @param {{ zipPath?: string, requireZip?: boolean, maxZipBytes?: number }} [opts]
 */
export function auditApp(appDir, opts = {}) {
  const errors = [];
  const warnings = [];
  const passed = [];

  // 1. Icons
  for (const size of ICON_SIZES) {
    const file = findIcon(appDir, size);
    if (!file) {
      errors.push(`Ícone ${size}px ausente (public/icon/${size}.png)`);
      continue;
    }
    const dims = readPngSize(readFileSync(file));
    if (!dims) errors.push(`Ícone ${size}px não é um PNG válido`);
    else if (dims.width !== size || dims.height !== size) errors.push(`Ícone ${size}px tem ${dims.width}x${dims.height}`);
  }
  if (!errors.some((e) => e.startsWith('Ícone'))) passed.push('Ícones 16/32/48/128 presentes e com tamanho correto');

  // 2. Manifest
  const manifest = readManifestInfo(appDir);
  if (manifest.source === 'config') warnings.push('Manifest lido do wxt.config.ts (rode o build para auditar o manifest final)');
  if (manifest.manifestVersion !== 3) errors.push(`manifest_version deve ser 3 (encontrado ${manifest.manifestVersion})`);

  // 3. Listing
  const listing = readListing(appDir);
  const justification = listing
    ? (Object.entries(listing.sections).find(([k]) => /justifica|permission/.test(k))?.[1] ?? '').toLowerCase()
    : '';
  const isJustified = (perm) => justification.includes(perm.toLowerCase());

  if (!listing) errors.push('store/listing.md não existe');
  else {
    const short = listing.fields.short_description;
    if (!short) errors.push('listing.md sem short_description no front matter');
    else if (short.length > SHORT_DESCRIPTION_MAX) errors.push(`short_description tem ${short.length} caracteres (máx. ${SHORT_DESCRIPTION_MAX})`);
    else passed.push(`short_description com ${short.length}/${SHORT_DESCRIPTION_MAX} caracteres`);
    const title = listing.fields.title;
    if (!title) errors.push('listing.md sem title no front matter');
    else if (title.length > TITLE_MAX) errors.push(`title tem ${title.length} caracteres (máx. ${TITLE_MAX})`);
    if (!Object.keys(listing.sections).some((k) => k.startsWith('descri'))) warnings.push('listing.md sem seção "## Descrição" (SEO)');
    if (!justification) warnings.push('listing.md sem seção "## Justificativa de permissões"');
  }

  // 4. Permissions
  const required = [...manifest.permissions, ...manifest.hostPermissions, ...manifest.contentScriptMatches];
  const optional = [...manifest.optionalPermissions, ...manifest.optionalHostPermissions];
  for (const perm of new Set(required)) {
    if (isDangerous(perm)) {
      if (isJustified(perm)) warnings.push(`Permissão sensível "${perm}" é obrigatória (justificada, mas prefira optional_* sob demanda)`);
      else errors.push(`Permissão perigosa não justificada: "${perm}" (use activeTab/scripting ou optional_*)`);
    } else if (SENSITIVE_PERMISSIONS.includes(perm) && !isJustified(perm)) {
      warnings.push(`Permissão "${perm}" sem justificativa (prefira activeTab + scripting)`);
    } else if (!isJustified(perm) && listing) {
      warnings.push(`Permissão "${perm}" sem justificativa no listing.md (a CWS pede uma por permissão)`);
    }
  }
  for (const perm of new Set(optional)) {
    if ((isDangerous(perm) || SENSITIVE_PERMISSIONS.includes(perm)) && !isJustified(perm)) {
      warnings.push(`Permissão opcional "${perm}" sem justificativa no listing.md`);
    }
  }
  if (!errors.some((e) => e.includes('Permissão'))) passed.push(`Permissões: ${required.join(', ') || 'nenhuma'}${optional.length ? ` | opcionais: ${optional.join(', ')}` : ''}`);

  // 5. Locales
  if (manifest.defaultLocale) {
    const file = join(appDir, 'public', '_locales', manifest.defaultLocale, 'messages.json');
    if (!existsSync(file)) errors.push(`default_locale "${manifest.defaultLocale}" sem public/_locales/${manifest.defaultLocale}/messages.json`);
    else {
      const messages = JSON.parse(readFileSync(file, 'utf8'));
      const used = [...readFileSync(join(appDir, 'wxt.config.ts'), 'utf8').matchAll(/__MSG_(\w+)__/g)].map((m) => m[1]);
      const missing = used.filter((k) => !Object.keys(messages).some((m) => m.toLowerCase() === k.toLowerCase()));
      if (missing.length) errors.push(`Chaves ausentes em _locales/${manifest.defaultLocale}: ${missing.join(', ')}`);
      else passed.push(`_locales/${manifest.defaultLocale} completo`);
    }
  }

  // 6. Zip
  const zipPath = opts.zipPath ?? findLatestZip(appDir);
  const maxZip = opts.maxZipBytes ?? MAX_ZIP_BYTES;
  if (!zipPath || !existsSync(zipPath)) {
    (opts.requireZip ? errors : warnings).push('Nenhum .zip em .output/ (rode `pnpm zip:app <app>`)');
  } else {
    const size = statSync(zipPath).size;
    const kb = (size / 1024).toFixed(1);
    if (size > maxZip) errors.push(`Zip com ${kb} KB excede ${(maxZip / 1024 / 1024).toFixed(0)} MB (dependência inchando o bundle?)`);
    else passed.push(`Zip ${kb} KB (< ${(maxZip / 1024 / 1024).toFixed(0)} MB)`);
  }

  return { errors, warnings, passed, manifest, zipPath };
}
