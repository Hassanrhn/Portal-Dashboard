# Testing a page

These pages are static, so a headless browser is enough to check them. Chromium and Playwright must be installed (`npm i -D playwright`, then `npx playwright install chromium`).

```bash
node tools/check-page.js "$PWD/pages/transactions.html" /tmp/tx shot dark shot
node tools/check-page.js "$PWD/pages/transactions.html" /tmp/tx-m mobile shot
```

```bash
node tools/check-page.js "$PWD/design-system/preview/index.html#otp" /tmp/ds dark   # design system pages by hash
node tools/check-page.js "$PWD/pages/settings.html" /tmp/st 'click:#tab-security'  # click through before the shot
node tools/check-overflow.js                                                       # 390px overflow on all 18 dashboard pages and the 3 doc pages
```

- The script prints `no errors`, or each console error, warning or CSP violation.
- It writes `/tmp/tx-0.png`, `/tmp/tx-1.png` and so on: one for each `shot`, plus the final state.
- Actions run in order:
  - `dark` switches the theme
  - `click:<css selector>` clicks an element
  - `type:<selector>=<text>` fills a field
  - `wait:<ms>` pauses
  - `mobile` (anywhere in the list) uses an iPhone 13 viewport from the start
  - `full` captures the full page

Check before you push:

1. No console errors.
2. Light and dark both look right.
3. 390px wide: no horizontal page scroll; the sidebar becomes a drawer.
4. Keyboard: Tab reaches every control, Esc closes drawers, dialogs and menus.
5. Rebuild tokens if any JSON changed: `node design-system/scripts/build-tokens.mjs`.
6. Rebuild the documentation pages if any of `docs/DESIGN-PROCESS.md`, `docs/FRONTEND.md` or `docs/API.md` changed: `node tools/build-docs.mjs` (no dependencies; commit the generated `pages/doc-*.html`).
