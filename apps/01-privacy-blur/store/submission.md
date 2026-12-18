# Chrome Web Store — campos da submissão (Privacy Blur)

## Store listing
- **Name** (vem do `_locales`): Privacy Blur – Hide Sensitive Info / Privacy Blur – Ocultar Dados na Tela
- **Summary** (vem do `_locales`, 92/132): Blur emails, money, tokens and any element on any page before screen sharing or screenshots.
- **Category:** Tools (Productivity)
- **Language:** English (+ tradução pt-BR)
- **Description:** seção "Descrição" de `listing.md`
- **Screenshots (1280×800):** `images/01-hero.png` … `images/05-privacy.png`, nessa ordem
- **Small promo tile (440×280):** `images/promo-small-440x280.png`
- **Marquee (1400×560, opcional):** `images/promo-marquee-1400x560.png`
- **Store icon (128×128):** `public/icon/128.png`

## Privacy practices
- **Single purpose:** Privacy Blur blurs sensitive information on the web page the user is viewing (manually by clicking elements, or automatically by pattern), so it is not exposed during screen sharing, recordings or screenshots.
- **activeTab:** Used only after the user clicks the toolbar icon or presses Alt+B, to blur elements on the current tab.
- **scripting:** Injects the extension's own blur script into the current tab on demand; no content script runs automatically.
- **storage:** Stores the user's settings (blur intensity, detectors, presets) and per-site blur rules locally in chrome.storage.local.
- **Host permissions (optional):** Never granted at install. When a Pro user turns on "Auto-apply when opening this site", Chrome asks for access to that single site (e.g. https://stripe.com/*) so saved blur rules are re-applied when the page loads.
- **Remote code:** No, I am not using remote code.
- **Data usage:** only "Authentication information" (the license key the user pastes is sent to LemonSqueezy to activate/validate the Pro license). Nothing else is collected.
- **Certifications:** marcar as 3.
- **Privacy policy URL:** URL pública de `docs/privacy/01-privacy-blur/index.html`.
