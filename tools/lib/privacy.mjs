import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readListing, readManifestInfo, resolveLocalized } from './app-info.mjs';

/** Plain-language explanation of each permission, in both store languages. */
export const PERMISSION_TEXT = {
  storage: { en: 'Save your settings and data locally in your browser.', pt: 'Salvar suas configurações e dados localmente no seu navegador.' },
  activeTab: {
    en: 'Access the current tab only after you click the extension, to perform the action you requested.',
    pt: 'Acessar a aba atual somente depois que você clica na extensão, para executar a ação solicitada.',
  },
  scripting: {
    en: 'Inject the extension’s own script into the current page when you trigger a feature.',
    pt: 'Injetar o script da própria extensão na página atual quando você aciona um recurso.',
  },
  sidePanel: { en: 'Show the extension interface in Chrome’s side panel.', pt: 'Exibir a interface da extensão no painel lateral do Chrome.' },
  tabs: {
    en: 'Read the titles and URLs of open tabs, only when you use a feature that needs it.',
    pt: 'Ler títulos e URLs das abas abertas, somente quando você usa um recurso que precisa disso.',
  },
  contextMenus: { en: 'Add shortcuts to the right-click menu.', pt: 'Adicionar atalhos ao menu do botão direito.' },
  clipboardWrite: { en: 'Copy results to your clipboard when you ask.', pt: 'Copiar resultados para a área de transferência quando você pede.' },
  downloads: { en: 'Save files you export to your computer.', pt: 'Salvar no seu computador os arquivos que você exporta.' },
  alarms: { en: 'Schedule periodic local tasks (e.g. license re-validation).', pt: 'Agendar tarefas locais periódicas (ex: revalidação da licença).' },
};

const hostText = (pattern) => ({
  en: `Access pages matching \`${pattern}\`, only if you enable the feature that needs it.`,
  pt: `Acessar páginas que correspondem a \`${pattern}\`, somente se você ativar o recurso que precisa disso.`,
});

function stringArray(source, key) {
  const m = source.match(new RegExp(`\\b${key}\\s*:\\s*\\[([^\\]]*)\\]`));
  return m ? [...m[1].matchAll(/['"`]([^'"`]+)['"`]/g)].map((x) => x[1]) : [];
}

/** Collects everything the policy depends on, from the manifest, listing and src/config.ts. */
export function collectPrivacyFacts(appDir, overrides = {}) {
  const manifest = readManifestInfo(appDir);
  const listing = readListing(appDir);
  const configPath = join(appDir, 'src', 'config.ts');
  const config = existsSync(configPath) ? readFileSync(configPath, 'utf8') : '';
  const name = overrides.name ?? listing?.fields.title ?? resolveLocalized(appDir, manifest.name) ?? 'This extension';
  const contact = overrides.contact ?? config.match(/supportEmail\s*:\s*['"`]([^'"`]+)['"`]/)?.[1] ?? null;
  const usesLicensing = /lemonsqueezy|productId\s*:/i.test(config);
  const externalServices = overrides.externalServices ?? stringArray(config, 'externalServices');
  return {
    name,
    contact,
    usesLicensing,
    externalServices,
    permissions: [...new Set(manifest.permissions)],
    optionalPermissions: [...new Set(manifest.optionalPermissions)],
    hostPermissions: [...new Set([...manifest.hostPermissions, ...manifest.optionalHostPermissions])],
    updatedAt: overrides.date ?? new Date().toISOString().slice(0, 10),
  };
}

const T = {
  en: {
    title: (n) => `${n} — Privacy Policy`,
    updated: 'Last updated',
    summaryH: 'Summary',
    summary: (n) =>
      `${n} runs entirely in your browser. We do not collect, sell or share personal data, and we do not use analytics or tracking. There is no account and no server of our own.`,
    dataH: 'Data stored',
    data: 'Settings and content you create are stored only in your browser (chrome.storage). Uninstalling the extension deletes them.',
    permsH: 'Permissions and why they are needed',
    optionalNote: '(optional — requested only when you enable the related feature)',
    licenseH: 'License validation',
    license:
      'If you buy Pro, your license key is sent to LemonSqueezy (api.lemonsqueezy.com) to activate and periodically validate it. Only the key and an instance name are sent; no browsing data. See https://www.lemonsqueezy.com/privacy.',
    externalH: 'Third-party services',
    external: 'The extension may contact the following public services, only when you use the related feature:',
    noneH: 'What we never do',
    none: 'We never read or transmit your browsing history, page contents, passwords or form data to any server.',
    contactH: 'Contact',
    changes: 'Changes to this policy will be published on this page.',
  },
  pt: {
    title: (n) => `${n} — Política de Privacidade`,
    updated: 'Última atualização',
    summaryH: 'Resumo',
    summary: (n) =>
      `${n} funciona inteiramente no seu navegador. Não coletamos, vendemos nem compartilhamos dados pessoais, e não usamos analytics nem rastreamento. Não há conta nem servidor próprio.`,
    dataH: 'Dados armazenados',
    data: 'Configurações e conteúdos que você cria ficam apenas no seu navegador (chrome.storage). Desinstalar a extensão apaga esses dados.',
    permsH: 'Permissões e por que são necessárias',
    optionalNote: '(opcional — solicitada apenas quando você ativa o recurso relacionado)',
    licenseH: 'Validação de licença',
    license:
      'Se você comprar o Pro, sua chave de licença é enviada à LemonSqueezy (api.lemonsqueezy.com) para ativação e validação periódica. Apenas a chave e um nome de instância são enviados; nenhum dado de navegação. Veja https://www.lemonsqueezy.com/privacy.',
    externalH: 'Serviços de terceiros',
    external: 'A extensão pode consultar os seguintes serviços públicos, somente quando você usa o recurso relacionado:',
    noneH: 'O que nunca fazemos',
    none: 'Nunca lemos nem transmitimos seu histórico, conteúdo de páginas, senhas ou dados de formulários para qualquer servidor.',
    contactH: 'Contato',
    changes: 'Alterações nesta política serão publicadas nesta página.',
  },
};

function permissionLines(facts, lang) {
  const lines = [];
  for (const p of facts.permissions) lines.push(`\`${p}\` — ${(PERMISSION_TEXT[p] ?? { en: 'Used by a core feature.', pt: 'Usada por um recurso principal.' })[lang]}`);
  for (const p of facts.optionalPermissions)
    lines.push(`\`${p}\` ${T[lang].optionalNote} — ${(PERMISSION_TEXT[p] ?? { en: 'Used by an optional feature.', pt: 'Usada por um recurso opcional.' })[lang]}`);
  for (const h of facts.hostPermissions) lines.push(`\`${h}\` ${T[lang].optionalNote} — ${hostText(h)[lang]}`);
  return lines;
}

export function renderPrivacyMarkdown(facts) {
  const section = (lang) => {
    const t = T[lang];
    const out = [`## ${t.title(facts.name)}`, '', `_${t.updated}: ${facts.updatedAt}_`, '', `### ${t.summaryH}`, t.summary(facts.name), '', `### ${t.dataH}`, t.data, ''];
    out.push(`### ${t.permsH}`, ...permissionLines(facts, lang).map((l) => `- ${l}`), '');
    if (facts.usesLicensing) out.push(`### ${t.licenseH}`, t.license, '');
    if (facts.externalServices.length) out.push(`### ${t.externalH}`, t.external, ...facts.externalServices.map((s) => `- ${s}`), '');
    out.push(`### ${t.noneH}`, t.none, '');
    if (facts.contact) out.push(`### ${t.contactH}`, facts.contact, '');
    out.push(t.changes, '');
    return out.join('\n');
  };
  return `# ${facts.name}\n\n${section('en')}\n---\n\n${section('pt')}`;
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const linkify = (s) => s.replace(/https:\/\/[\w.-]+(?:\/[\w./-]*)?/g, (url) => `<a href="${url}">${url}</a>`);
/** Minimal inline markdown: `code`, **bold** and bare https links (never inside code). */
const inline = (s) =>
  esc(s)
    .split('`')
    .map((part, i) => (i % 2 ? `<code>${part}</code>` : linkify(part).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')))
    .join('');

export function renderPrivacyHtml(facts) {
  const md = renderPrivacyMarkdown(facts);
  const html = [];
  let inList = false;
  for (const line of md.split('\n')) {
    const isItem = line.startsWith('- ');
    if (isItem && !inList) html.push('<ul>');
    if (!isItem && inList) html.push('</ul>');
    inList = isItem;
    if (isItem) html.push(`<li>${inline(line.slice(2))}</li>`);
    else if (line.startsWith('### ')) html.push(`<h3>${inline(line.slice(4))}</h3>`);
    else if (line.startsWith('## ')) html.push(`<h2>${inline(line.slice(3))}</h2>`);
    else if (line.startsWith('# ')) html.push(`<h1>${inline(line.slice(2))}</h1>`);
    else if (line === '---') html.push('<hr>');
    else if (/^_.*_$/.test(line)) html.push(`<p class="muted">${inline(line.slice(1, -1))}</p>`);
    else if (line) html.push(`<p>${inline(line)}</p>`);
  }
  if (inList) html.push('</ul>');
  const body = html.join('\n');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(facts.name)} — Privacy Policy</title>
<style>
body{font:16px/1.6 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:720px;margin:2rem auto;padding:0 1rem;color:#18181b;background:#fff}
h1{font-size:1.6rem}h2{margin-top:2rem;font-size:1.3rem}h3{font-size:1.05rem;margin-top:1.4rem}
.muted{color:#71717a;font-size:.9rem}a{color:#2752e0}hr{margin:2.5rem 0;border:0;border-top:1px solid #e4e4e7}
@media (prefers-color-scheme:dark){body{background:#09090b;color:#f4f4f5}a{color:#93b4ff}hr{border-color:#27272a}}
</style>
</head>
<body>
${body}
</body>
</html>
`;
}

/** Writes docs/privacy/<slug>/index.html + privacy.md and returns their paths. */
export function writePrivacyPolicy(root, slug, facts) {
  const dir = join(root, 'docs', 'privacy', slug);
  mkdirSync(dir, { recursive: true });
  const html = join(dir, 'index.html');
  const md = join(dir, 'privacy.md');
  writeFileSync(html, renderPrivacyHtml(facts));
  writeFileSync(md, renderPrivacyMarkdown(facts));
  return { html, md };
}
