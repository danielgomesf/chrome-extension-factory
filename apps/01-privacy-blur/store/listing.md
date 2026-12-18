---
title: Privacy Blur – Hide Sensitive Info
short_description: Blur emails, money, tokens and any element on any page before screen sharing or screenshots.
category: Productivity
language: en, pt_BR
price: one-time US$ 9–15 (Pro, LemonSqueezy)
---

## Descrição

**Share your screen without leaking private data.** Privacy Blur lets you blur any part of any web page in one click — balances, customer emails, API keys, dashboards — before you record a video, go live, join a meeting or take a screenshot.

**Free**
- Click to blur: hover highlights elements, click blurs them (click again to unblur). The page layout never changes.
- 3 intensities (light 4px, medium 8px, strong 14px).
- Undo, clear all and pause with **Alt+B**.

**Pro (one-time payment)**
- **Auto-blur by Regex** in 1 click: emails, money (R$, $, €), CPF/CNPJ, credit cards, phone numbers and API tokens (`sk-…`, `Bearer …`, GitHub, AWS).
- **Rules per domain**: save what you blurred on your bank, Stripe or Analytics and re-apply automatically when the site opens.
- **Presets** like "Live / Meeting" with your favorite intensity and detectors.

**Privacy first:** everything runs locally in your browser. No account, no tracking, no data leaves your computer. The extension only touches a page after you click it.

*PT-BR:* Borre e-mails, valores, CPFs, tokens e qualquer elemento da página antes de compartilhar a tela, gravar vídeo ou tirar print. Tudo roda localmente no navegador.

## Justificativa de permissões

- activeTab: the page is only accessed after the user clicks the extension icon or presses Alt+B, to blur elements on that tab.
- scripting: injects the blur script into the current tab on demand (no content script runs automatically).
- storage: saves intensity, detectors, presets and per-domain rules locally (chrome.storage.local).
- https://*/* and http://*/* (optional_host_permissions): never granted by default. Requested for a single domain (e.g. https://stripe.com/*) only when a Pro user enables "Auto-apply when opening this site", so saved blur rules can be re-applied on page load.

## Keywords

blur screen, privacy blur, hide sensitive info, blur screenshot, ocultar dados tela, screen share privacy, blur email, hide api key
