# SPEC.md — Chrome Extension Factory (Monorepo MV3)

## 1. Visão Geral e Objetivo
Construir um monorepo modular ("Extension Factory") em **Manifest V3** capaz de gerar, testar e empacotar múltiplas extensões de Chrome independentes compartilhando toda a infraestrutura repetitiva:

- Storage tipado e mocks do `chrome.*` para testes automatizados
- Sistema unificado de licença Pro (LemonSqueezy License Key API + cache offline + Paywall UI)
- Biblioteca de componentes UI otimizada para larguras estreitas (`360px–420px` de Popup/Side Panel)
- Mensageria tipada entre Background, Side Panel/Popup e Content Scripts
- i18n (`en` e `pt_BR`) + empacotamento `.zip` pronto para a Chrome Web Store (CWS)
- Gerador de página estática de Política de Privacidade (obrigatória na CWS, hospedável grátis no GitHub Pages)

### Regras Inegociáveis da Fábrica
1. **Zero backend próprio:** Tudo roda 100% client-side. A única chamada externa opcional de infraestrutura é a validação da chave de licença (LemonSqueezy) e, quando aplicável, API pública de referência (ex: FIPE no app 05).
2. **Higiene estrita de permissões (Aprovação rápida na CWS):** Nunca pedir `<all_urls>` ou `tabs` por padrão se `activeTab` + `scripting` resolverem. Recursos que precisem de acesso amplo (ex: auto-blur automático ao carregar site ou exportar todas as abas abertas) devem usar `optional_permissions` / `optional_host_permissions` solicitadas sob demanda via `chrome.permissions.request()`.
3. **Imunidade a quebra de layout de terceiros:** Nenhuma extensão depende de seletores CSS frágeis de redes sociais ou marketplaces. Toda interface principal vive no `chrome.sidePanel` ou `popup` isolado, com fallback manual garantido.
4. **Build independente por extensão:** Cada pasta em `apps/` gera seu próprio `.zip` enxuto (bundle tree-shaked, sem código das outras extensões).
5. **Execução sequencial:** Construir primeiro toda a camada `packages/` + `tools/` + **apenas o App 01 completo** como prova de ponta a ponta da fábrica. Os Apps 02 a 05 serão implementados um por vez sob demanda seguindo exatamente os blueprints da Seção 5.

---

## 2. Stack Tecnológica (Fixa)
- **Gerenciador de Monorepo:** `pnpm` workspaces
- **Build MV3:** **WXT** (`wxt` + `@wxt-dev/module-react`) — suporta nativamente Manifest V3, `sidePanel`, `popup`, `content scripts`, `background`, HMR e comando `wxt zip` pronto para a CWS
- **UI & Linguagem:** React 19, TypeScript `strict`, Tailwind CSS, `lucide-react`
- **Validação:** `zod`
- **Testes:** `vitest` + `@testing-library/react` + mocks reutilizáveis da API `chrome.*`

---

## 3. Arquitetura do Monorepo

```text
├── CLAUDE.md                           # Manual ultra-conciso para rodar novos apps no plano Pro (gerar ao final)
├── SPEC.md                             # Esta especificação global
├── package.json                        # Scripts raiz: test, typecheck, lint, build:app, zip:app, new:app
├── pnpm-workspace.yaml                 # packages/* e apps/*
├── tsconfig.base.json                  # TypeScript strict compartilhado
├── docs/
│   └── privacy/                        # Políticas de privacidade HTML/MD geradas por app (GitHub Pages)
├── tools/
│   ├── new-app.mjs                     # Scaffolder CLI: cria nova extensão em apps/ a partir do template base
│   ├── check-cws.mjs                   # Auditor pré-upload: valida ícones, permissões, tamanho do zip e manifest
│   └── generate-privacy.mjs            # Gera política de privacidade enxuta coerente com as permissões do app
├── packages/
│   ├── core-storage/                   # Wrapper tipado sobre chrome.storage.local / sync + schema Zod + migração + mock Vitest
│   ├── core-messaging/                 # Barramento tipado (request/response) entre UI, Background e Content Scripts
│   ├── core-licensing/                 # Validação LemonSqueezy (/v1/licenses/activate e /validate), cache offline 7 dias,
│   │                                   # limites Free vs Pro, modo dev unlock e componente <ProGate/> + <LicenseModal/>
│   ├── core-i18n/                      # Helper tipado de tradução (en / pt-BR) compatível com _locales do Chrome
│   ├── core-ui/                        # Primitivos compactos (360–420px): Shell, Header, Tabs, Card, Button, Input,
│   │                                   # CurrencyInput, Toggle, Badge, Toast, EmptyState, AffiliateBanner, UpgradeBanner
│   └── test-utils/                     # Mocks completos de chrome.storage, chrome.runtime, chrome.tabs e chrome.permissions
└── apps/
    ├── 01-privacy-blur/                # App 1: Blur de Privacidade Universal (IMPLEMENTAR NA FASE 1)
    ├── 02-prompt-dock/                 # App 2: Side Panel de Prompts com Variáveis (sob demanda)
    ├── 03-margem-pro/                  # App 3: Calculadora de Lucro Shopee / Mercado Livre (sob demanda)
    ├── 04-clean-md/                    # App 4: Web Clipper Limpo para Markdown & IA (sob demanda)
    └── 05-radar-carro/                 # App 5: Comparador de Carros Usados + FIPE (sob demanda)
```

### Estrutura Padrão Obrigatória de Cada Pasta em `apps/0X-<slug>/`
```text
apps/0X-<slug>/
├── package.json
├── wxt.config.ts                       # Manifest V3 mínimo, nome, versão, permissões e default_locale
├── public/
│   ├── icon/                           # 16.png, 32.png, 48.png, 128.png (gerar SVG + PNG limpos por script)
│   └── _locales/                       # en/messages.json e/ou pt_BR/messages.json
├── entrypoints/
│   ├── background.ts                   # Service worker enxuto (instalação, abertura do sidePanel, atalhos)
│   ├── sidepanel/ ou popup/            # Interface principal consumindo @factory/core-ui
│   └── content.ts                      # Apenas se o app precisar interagir com a página ativa
├── src/
│   ├── config.ts                       # ID do produto LemonSqueezy, limites Free, URLs de checkout e afiliados
│   ├── domain/                         # Lógica pura 100% desacoplada da UI (onde ficam os testes unitários)
│   └── components/                     # Componentes específicos do app
├── tests/                              # Testes Vitest da lógica de domínio + limites Free/Pro
└── store/
    └── listing.md                      # Título CWS, descrição curta (<=132c), descrição SEO, justificativa de permissões
```

---

## 4. Especificação dos Pacotes Compartilhados (`packages/`)

### 4.1 `@factory/core-storage`
- API `createStorageBucket(key, zodSchema, defaultValue, area: 'local' | 'sync')` com métodos `get()`, `set()`, `update(fn)` e `subscribe(cb)`.
- Valida dados lidos com `zod.safeParse`; em caso de corrupção ou versão antiga, aplica fallback seguro sem quebrar a UI.
- Inclui `createMemoryStorageMock()` para os testes rodarem sem navegador.

### 4.2 `@factory/core-licensing`
- Fluxo de licença **LemonSqueezy License Key** (sem precisar de backend próprio):
  - `activateLicense(key, instanceName)` → POST `https://api.lemonsqueezy.com/v1/licenses/activate`
  - `validateLicense(key, instanceId)` → POST `https://api.lemonsqueezy.com/v1/licenses/validate`
  - Valida `meta.store_id` e `meta.product_id` definidos no `config.ts` do app para impedir que a chave de uma extensão destrave outra.
  - **Offline grace period (7 dias):** Salva timestamp da última validação válida em `chrome.storage.local` para o usuário Pro não perder acesso sem internet.
  - **Modo mock local (`VITE_MOCK_PRO=true`):** Facilita desenvolvimento e testes visuais do modo Pro.
- Hook `useLicense()` retornando `{ isPro, status, activate, deactivate, checkoutUrl }`.
- Componentes prontos:
  - `<ProGate featureName="...">`: bloqueia suavemente recursos Pro exibindo resumo do benefício + botão de checkout + botão `"Já tenho uma chave"`.
  - `<LicenseModal />`: campo para colar chave, ativar ou desativar licença no dispositivo.

### 4.3 `@factory/core-ui`
- Design limpo, moderno, contraste alto, suporte a tema claro/escuro (`prefers-color-scheme` ou toggle manual).
- Pensado para **Sidebar (`360px–420px`) e Popup (`380px`)**: espaçamento compacto, zero scroll horizontal, botões de ação direta com feedback imediato (`Copiado!`, `Salvo!`).
- Inclui `<AffiliateBanner />` discreto e configurável (usado principalmente no App 05, desativado nos demais).

### 4.4 `tools/check-cws.mjs`
Script executável antes de qualquer upload na Chrome Web Store que verifica e falha se:
- Faltar ícone `16`, `32`, `48` ou `128` px.
- O manifest tiver permissões perigosas não justificadas (`<all_urls>`, `webRequest`, `history`, `cookies`).
- `store/listing.md` não existir ou o `short_description` exceder 132 caracteres.
- O `.zip` final ultrapassar 2 MB (sinal de bundle inchado por erro de dependência).

---

## 5. Blueprints dos 5 Projetos (Implementação Um Por Vez)

### App 01 — `01-privacy-blur` (Blur de Privacidade Universal) — **CONSTRUIR NA FASE 1**
- **Idiomas / Moeda:** `en` (padrão) + `pt_BR` | Pagamento único US$ 9–15 (LemonSqueezy)
- **Permissões MV3:** `activeTab`, `scripting`, `storage`. Opcional sob demanda: `host_permissions` apenas quando usuário Pro ativar *"Auto-aplicar ao abrir este domínio"*.
- **Interface:** Popup compacto (`360px`) + modo de seleção visual na página ativa (`content.ts` injetado sob demanda).
- **Funcionalidades Core:**
  - **Modo Clique para Borrar:** Ativa cursor de inspeção com destaque sutil ao passar o mouse; clicar em qualquer elemento aplica `filter: blur(8px)` (intensidade ajustável: 4px, 8px, 14px) com camada protetora sem alterar o layout da página.
  - **Desfazer / Limpar tudo / Pausar blur** com atalho de teclado (`Alt+B`) ou botão no popup.
  - **Auto-Blur por Regex (Pro):** Detecta e borra automaticamente nós de texto contendo e-mails, valores monetários (`R$`, `$`, `€`), CPFs/CNPJs, cartões, telefones e chaves/tokens (`sk-...`, `Bearer ...`).
  - **Regras Persistentes por Domínio (Pro):** Salva seletores relativos + regras de Regex por hostname para reaplicar automaticamente ao abrir o site (ex: painel bancário, Stripe, Analytics).
- **Free vs Pro:**
  - *Free:* Blur manual ilimitado na aba atual + ajuste de intensidade + limpar tudo.
  - *Pro:* Auto-blur por Regex em 1 clique + salvar regras por domínio + presets personalizados (ex: "Modo Live/Reunião").
- **Keywords CWS:** `blur screen`, `privacy blur`, `hide sensitive info`, `blur screenshot`, `ocultar dados tela`.

---

### App 02 — `02-prompt-dock` (Side Panel de Prompts com Variáveis)
- **Idiomas / Moeda:** `en` (padrão) + `pt_BR` | Pagamento único US$ 12–19 (LemonSqueezy)
- **Permissões MV3:** `sidePanel`, `storage`, `activeTab` (opcional apenas ao clicar em "Inserir no campo ativo", com fallback silencioso para `navigator.clipboard.writeText`).
- **Interface:** 100% no **Chrome Side Panel** (funciona lado a lado com ChatGPT, Claude, Gemini, Gmail ou qualquer site sem injetar nada no DOM deles).
- **Funcionalidades Core:**
  - Biblioteca organizada com busca instantânea por título/tag e atalho de cópia em 1 clique.
  - **Engine de Variáveis (`src/domain/template-engine.ts`):** Detecta automaticamente `{{variavel}}` ou `{{variavel:valor_padrao}}` no prompt, renderiza formulário rápido no Side Panel e gera o texto compilado pronto para copiar ou injetar no campo focado.
  - 8 prompts iniciais de exemplo úteis para o usuário já testar no primeiro minuto.
- **Free vs Pro:**
  - *Free:* Até 15 prompts salvos localmente + cópia em 1 clique + variáveis simples (até 2 por prompt).
  - *Pro:* Prompts ilimitados + pastas/tags + variáveis ilimitadas com defaults + importação/exportação JSON + sync entre dispositivos (`chrome.storage.sync`).
- **Keywords CWS:** `prompt manager`, `chatgpt prompt library`, `claude prompts`, `ai prompt templates`, `side panel prompts`.

---

### App 03 — `03-margem-pro` (Calculadora de Lucro Shopee & Mercado Livre)
- **Idiomas / Moeda:** `pt_BR` | Pagamento único R$ 19,90–29,90 (LemonSqueezy ou link PIX/checkout configurável)
- **Permissões MV3:** `sidePanel`, `storage`, `activeTab` (usado apenas no botão opcional *"Puxar preço desta aba"*, com fallback 100% manual).
- **Interface:** **Chrome Side Panel** otimizado para vendedores navegando na Shopee, Mercado Livre ou planilhas de fornecedores.
- **Funcionalidades Core (`src/domain/pricing.ts`):**
  - Presets editáveis de taxas (Shopee Padrão, Shopee Frete Grátis Extra, Mercado Livre Clássico, Mercado Livre Premium + tarifa fixa por faixa de preço), todos editáveis pelo usuário caso o marketplace altere regras.
  - **Modo 1 — Margem Real:** Informa custo do produto, embalagem, imposto (Simples/MEI %), preço de venda, cupom/ads → mostra lucro líquido em R$, margem %, ROI % e breakdown visual.
  - **Modo 2 — Precificação Reversa:** Informa custo + margem desejada (%) → calcula o preço exato de venda para não tomar prejuízo.
  - **Leitor Opcional da Aba:** Botão que lê apenas `document.title` e padrões de preço (`R$ XX,XX`) visíveis na aba ativa para agilizar simulação.
- **Free vs Pro:**
  - *Free:* Simulador individual (1 marketplace por vez) + edição de taxas.
  - *Pro:* Comparativo Shopee × Mercado Livre lado a lado + biblioteca ilimitada de SKUs salvos + simulador de Oferta Relâmpago/Cupons + exportação CSV.
- **Keywords CWS:** `calculadora shopee`, `calculadora mercado livre`, `margem de lucro marketplace`, `taxa shopee`, `precificação ecommerce`.

---

### App 04 — `04-clean-md` (Web Clipper Limpo para Markdown & IA)
- **Idiomas / Moeda:** `en` (padrão) + `pt_BR` | Pagamento único US$ 9–15 (LemonSqueezy)
- **Permissões MV3:** `activeTab`, `scripting`, `storage`. Opcional sob demanda: `tabs` (solicitada apenas quando o usuário Pro clicar em *"Exportar todas as abas"*).
- **Interface:** Popup compacto (`380px`) com preview rápido do Markdown, contagem de palavras e **estimativa leve de tokens** (`src/domain/token-estimator.ts`, heurística rápida sem WASM pesado).
- **Funcionalidades Core:**
  - Extração limpa usando `@mozilla/readability` + conversão via `turndown` (com suporte a tabelas GFM e blocos de código preservando linguagem).
  - Modos de captura: **Artigo completo** ou **Apenas texto selecionado**.
  - Opções rápidas: remover links, remover imagens (reduzindo tokens para colar em LLMs), incluir URL + título no topo.
- **Free vs Pro:**
  - *Free:* Copiar ou baixar `.md` da aba atual + estimativa de tokens + modo seleção.
  - *Pro:* Templates customizados (Frontmatter YAML para Obsidian, Wrapper de Prompt para LLM) + exportar todas as abas abertas em um único `.md` ou `.zip` + regras de limpeza salvas.
- **Keywords CWS:** `webpage to markdown`, `copy as markdown`, `markdown clipper`, `obsidian web clipper`, `save article for ai`.

---

### App 05 — `05-radar-carro` (Comparador de Carros Usados + FIPE)
- **Idiomas / Moeda:** `pt_BR` | Freemium R$ 14,90 pagamento único + **Afiliado de Consulta de Placa / Seguro**
- **Permissões MV3:** `sidePanel`, `storage`, `activeTab`.
- **Interface:** **Chrome Side Panel** que acompanha o usuário enquanto navega por Webmotors, OLX, Mercado Livre ou Facebook Marketplace.
- **Funcionalidades Core:**
  - **Captura Universal Sem Scraping Frágil:** Ao clicar em *"Salvar anúncio atual"*, lê apenas `window.location.href`, `og:title`, `og:image` e heurística opcional de preço/ano/km da página — abrindo campos limpos editáveis para o usuário confirmar/ajustar em 3 segundos.
  - **Comparativo Lado a Lado:** Ordena carros salvos por preço, km, ano, diferença para FIPE (via consulta sob demanda à API pública de FIPE ou valor manual) e estimativa rápida de IPVA por UF.
  - **Mini-Checklist & Notas por Anúncio:** Permite marcar sinais de alerta ("Passagem por leilão?", "Manual e chave reserva?", "Pneus ok?") e somar custo estimado de revisão inicial ao preço real de compra.
  - **Monetização Dupla:** `<AffiliateBanner />` contextual em cada carro salvo (*"Checar histórico de leilão e sinistro pela placa"*) + link discreto para o Hub Automotivo web.
- **Free vs Pro:**
  - *Free:* Salvar e comparar até 3 anúncios simultâneos + consulta FIPE + notas básicas.
  - *Pro:* Anúncios ilimitados + custo real estimado (preço + IPVA + revisão) + exportação do comparativo pronto para WhatsApp/PDF (`window.print`).
- **Keywords CWS:** `comparar carros usados`, `tabela fipe`, `comprar carro usado`, `webmotors comparador`, `checklist carro`.

---

## 6. Critérios de Aceite da Fase 1 (Núcleo da Fábrica + App 01)
Antes de considerar a fundação pronta para receber os Apps 02–05 no plano Pro:
1. `pnpm install` e `pnpm test` passando 100% em todos os pacotes `packages/*` e em `apps/01-privacy-blur`.
2. `pnpm typecheck` e `pnpm lint` sem erros.
3. `pnpm --filter 01-privacy-blur build` e `pnpm --filter 01-privacy-blur zip` gerando o pacote MV3 pronto para carregar em `chrome://extensions` (Modo Desenvolvedor) e subir na CWS.
4. `node tools/check-cws.mjs 01-privacy-blur` passando 100% sem alertas críticos.
5. `node tools/new-app.mjs --dry-run` validado (garantindo que criar o App 02 no futuro leva segundos).
6. Gerar `CLAUDE.md` ultra-conciso na raiz (<= 120 linhas) contendo:
   - Mapa dos pacotes compartilhados e como importar (`@factory/core-*`).
   - Comandos exatos para criar, testar, buildar e empacotar uma extensão.
   - Checklist de 5 linhas para implementar os Apps 02 a 05 gastando o mínimo de tokens no plano Pro.