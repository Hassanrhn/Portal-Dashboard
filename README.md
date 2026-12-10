# Portal Dashboard

**Docs:** [API specification](docs/API.md) (backend) · [Frontend guide](docs/FRONTEND.md) (frontend) · [Design process](docs/DESIGN-PROCESS.md) (product design)

The same three documents, with flow diagrams, open as standalone pages from the review hub (`index.html` → Documentation), outside the dashboard: [`pages/doc-product.html`](pages/doc-product.html), [`pages/doc-frontend.html`](pages/doc-frontend.html) and [`pages/doc-backend.html`](pages/doc-backend.html) (Docs in the sidebar, or the Documentation group in `index.html`).

A redesign prototype of Portal, the partner dashboard for The Orange Card's payment orchestration platform. It is static HTML, CSS and JS: no framework, and no build step apart from design tokens and the documentation pages.

- **Preview:** open `index.html` in a browser. It links to the 18 dashboard pages, the sign-in page and the design system site (`design-system/preview/index.html`).
- **Continue the work:** read [`docs/HANDOFF.md`](docs/HANDOFF.md) for structure, rules, the shared API and page status, then [`docs/FRONTEND.md`](docs/FRONTEND.md) for the details.
- **Design system:** see [`design-system/README.md`](design-system/README.md) for tokens, components and how a token change spreads through the system.
- **Testing:** see [`docs/TESTING.md`](docs/TESTING.md).
- **Product context:** see [`PROJECT_DESCRIPTION.md`](PROJECT_DESCRIPTION.md). The previous version's screenshots are in `Last version design/`; round 12 added what the December 2026 screenshots of the live portal show (Payment links, Checkout design, webhook wildcards and delivery queue, allowed offerings, the ForumPay guide). This is Portal v2; the earlier versions are in `archive/v1-round11/` and `archive/v1-round12/`.

## Folder map

```
index.html            Review hub
docs/                 HANDOFF, FRONTEND, API, DESIGN-PROCESS, TESTING
design-system/        tokens/*.json, css/ (portal.css, components incl. avatar, column-filter, notifications, otp),
                      js/, preview/ (design system site: index.html, preview-*.js, preview.css)
pages/                18 dashboard pages (incl. notifications.html) plus login.html,
                      and doc-product/doc-frontend/doc-backend.html (generated from docs/*.md)
  js/                 layout.js, notifications.js, notifications-page.js, create-payment.js, settings-otp.js,
                      one script per page, data/*.js sample data
tools/                check-page.js, check-overflow.js, build-docs.mjs
archive/v0/           First prototype, for reference
archive/v1-round11/   Frozen export of the round 11 version, before the round 12 gap fill
archive/v1-round12/   Frozen export of the round 12 version, before Portal v2
```

## Commands

```bash
node design-system/scripts/build-tokens.mjs                                     # rebuild tokens after editing design-system/tokens/*.json
node tools/build-docs.mjs                                                        # rebuild the doc pages after editing docs/*.md (no dependencies)
node tools/check-page.js "$PWD/pages/overview.html" /tmp/ov shot dark           # screenshot + console check (needs Playwright)
node tools/check-page.js "$PWD/pages/overview.html" /tmp/ov-m mobile shot       # same at iPhone 13 width
node tools/check-page.js "$PWD/design-system/preview/index.html#button" /tmp/ds # a design system page
node tools/check-overflow.js                                                    # 390px overflow on every dashboard page
```
