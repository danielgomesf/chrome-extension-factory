import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { listApps, ROOT } from './app-info.mjs';
import { writeIcons } from './icons.mjs';

export const TEMPLATE_DIR = join(ROOT, 'tools', 'templates', 'app');
const TEXT_EXT = /\.(ts|tsx|mts|json|md|html|css|mjs|example|gitkeep)$/;

export function toKebab(input) {
  return String(input)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const titleCase = (slug) => slug.replace(/^\d{2}-/, '').split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

/** "prompt-dock" → "02-prompt-dock" (next free number); "02-prompt-dock" is kept as is. */
export function resolveSlug(input, existing) {
  const kebab = toKebab(input);
  if (!kebab) throw new Error('Slug inválido');
  if (/^\d{2}-[a-z0-9]/.test(kebab)) return kebab;
  const next = existing.map((a) => Number.parseInt(a.slice(0, 2), 10)).reduce((max, n) => Math.max(max, n), 0) + 1;
  return `${String(next).padStart(2, '0')}-${kebab}`;
}

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

/**
 * Computes every file of a new app without touching the disk.
 * @param {{ slug: string, name?: string, ui?: 'popup'|'sidepanel', description?: string, color?: string, root?: string }} opts
 */
export function planApp(opts) {
  const root = opts.root ?? ROOT;
  const ui = opts.ui ?? 'popup';
  if (!['popup', 'sidepanel'].includes(ui)) throw new Error(`--ui deve ser "popup" ou "sidepanel" (recebido "${ui}")`);
  const slug = resolveSlug(opts.slug, listApps(root));
  const dir = join(root, 'apps', slug);
  if (existsSync(dir)) throw new Error(`apps/${slug} já existe`);
  const name = opts.name ?? titleCase(slug);
  const description = (opts.description ?? `${name}: describe the extension in up to 132 characters.`).slice(0, 132);

  const tokens = {
    __SLUG__: slug,
    __APP_NAME__: name,
    __DESCRIPTION__: description,
    __UI__: ui,
    __SHELL_VARIANT__: ui,
    __NAMESPACE__: slug.replace(/^\d{2}-/, ''),
  };
  const replaceAll = (text) => Object.entries(tokens).reduce((acc, [k, v]) => acc.split(k).join(v), text);

  const files = walk(TEMPLATE_DIR).map((src) => {
    const rel = replaceAll(relative(TEMPLATE_DIR, src));
    const raw = readFileSync(src);
    const content = TEXT_EXT.test(src) ? replaceAll(raw.toString('utf8')) : raw;
    return { path: join(dir, rel), rel, content };
  });

  if (ui === 'sidepanel') {
    const listing = files.find((f) => f.rel === join('store', 'listing.md'));
    if (listing) {
      listing.content = listing.content.replace(
        /(## Justificativa de permissões\n\n(?:- .*\n)*)/,
        '$1- sidePanel: the whole interface lives in Chrome\'s side panel, so it never injects UI into the pages the user visits.\n',
      );
    }
  }

  const leftovers = files.filter((f) => typeof f.content === 'string' && /__[A-Z_]+__/.test(f.content.replace(/__MSG_\w+__/g, '')));
  if (leftovers.length) throw new Error(`Tokens não substituídos em: ${leftovers.map((f) => f.rel).join(', ')}`);

  const icons = ['icon.svg', '16.png', '32.png', '48.png', '128.png'].map((f) => join('public', 'icon', f));
  return { slug, dir, name, ui, color: opts.color ?? '#2752e0', files, icons };
}

export function writeApp(plan) {
  for (const file of plan.files) {
    mkdirSync(dirname(file.path), { recursive: true });
    writeFileSync(file.path, file.content);
  }
  writeIcons(join(plan.dir, 'public', 'icon'), plan.color);
  return plan;
}
