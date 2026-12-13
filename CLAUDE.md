# Extension Factory — manual rápido

Monorepo pnpm de extensões Chrome **MV3** (WXT + React 19 + TS strict + Tailwind v4 + Vitest). Spec completa: `SPEC.md`.
Regras: zero backend, permissões mínimas (`activeTab`+`scripting`; acesso amplo só via `optional_*` + `chrome.permissions.request`), UI só em popup/side panel, cada app gera seu próprio zip.

## Pacotes compartilhados (`packages/`, importados como código-fonte TS)

| Import | Para quê |
|---|---|
| `@factory/core-storage` | `createStorageBucket(key, zodSchema, default, 'local'\|'sync', { migrate })` → `get/set/update/reset/subscribe`; dado corrompido cai no default. `createMemoryStorageMock()` p/ testes. React: `@factory/core-storage/react` → `useStorageBucket` |
| `@factory/core-messaging` | `createMessenger<Protocol>('ns')` → `send`, `sendToTab`, `onMessage` tipados (background ↔ UI ↔ content) |
| `@factory/core-licensing` | LemonSqueezy: `createLicenseManager(config)` (activate/refresh/deactivate, cache offline 7 dias, trava `store_id`+`product_id`), `defineLicenseConfig`, `defineLimits` (Free×Pro). React: `@factory/core-licensing/react` → `LicenseProvider`, `useLicense`, `<ProGate>`, `<LicenseModal>` |
| `@factory/core-i18n` | `createI18n({ en, pt_BR })` → `t(key, ...subs)` (usa `chrome.i18n` quando existe), `findMissingKeys` |
| `@factory/core-ui` | Shell, ShellBody, Header, Tabs, Card, Button(`feedback="Copiado!"`), Input, CurrencyInput (centavos), Toggle, Badge, Toast(`useToast`), EmptyState, Modal, AffiliateBanner (off por padrão), UpgradeBanner, ThemeProvider. CSS: `@import "@factory/core-ui/styles.css";` |
| `@factory/test-utils` | `installChromeMock()` (storage/runtime/tabs/permissions/i18n/scripting/sidePanel), `createFetchMock()` |

## Comandos

```bash
pnpm install
pnpm test                 # Vitest em packages/*, apps/*, tools
pnpm typecheck            # tsc --noEmit em todos os workspaces
pnpm lint
pnpm new:app <slug> --name "Nome" --ui popup|sidepanel   # --dry-run valida o template sem escrever
pnpm --filter <NN-slug> dev                              # Chrome com HMR
pnpm build:app <NN-slug>  # = pnpm --filter <NN-slug> build → apps/<NN-slug>/.output/chrome-mv3
pnpm zip:app <NN-slug>    # → apps/<NN-slug>/.output/<NN-slug>-<versão>-chrome.zip
pnpm check:cws <NN-slug>  # ícones, permissões perigosas, listing.md (≤132c), zip ≤2 MB; exit 1 = não subir
pnpm privacy <NN-slug>    # docs/privacy/<NN-slug>/index.html (en + pt-BR) p/ GitHub Pages
```

Modo Pro local: `apps/<app>/.env.local` com `VITE_MOCK_PRO=true` (nunca no build de produção).

## Estrutura de um app (`apps/NN-slug/`)

- `wxt.config.ts`: manifest mínimo; arrays de permissões como literais (o auditor lê).
- `entrypoints/background.ts`, `entrypoints/popup|sidepanel/` (App.tsx), `entrypoints/content.ts` só se precisar (injetar via `chrome.scripting` sob demanda).
- `src/config.ts`: `APP` (supportEmail, externalServices), `license` (storeId, productId, checkoutUrl), `limits`.
- `src/domain/`: lógica pura sem `chrome.*`/React → testes em `tests/`.
- `src/i18n.ts`: strings da UI (en + pt_BR); `public/_locales/*/messages.json`: nome/descrição do manifest.
- `store/listing.md`: front matter `title`, `short_description` + seções `## Descrição`, `## Justificativa de permissões` (uma linha por permissão), `## Keywords`.

## Checklist para os Apps 02–05 (mínimo de tokens)

1. `pnpm new:app <slug> --name "..." --ui sidepanel|popup && pnpm install` (o número NN é automático).
2. Leia só o blueprint do app na Seção 5 do `SPEC.md`; ajuste `wxt.config.ts` (permissões) e `src/config.ts` (LemonSqueezy + `defineLimits`).
3. Escreva a lógica em `src/domain/*.ts` + testes em `tests/` primeiro; depois a UI com `@factory/core-ui` e `<ProGate>` nos recursos Pro.
4. `pnpm test && pnpm typecheck && pnpm lint` até 100%.
5. `pnpm zip:app <app> && pnpm check:cws <app> && pnpm privacy <app>`; preencha `store/listing.md`.
