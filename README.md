# Portal Dashboard

**Docs:** [API specification](docs/API.md) (backend) · [Frontend guide](docs/FRONTEND.md) (frontend) · [Design process](docs/DESIGN-PROCESS.md) (product design)

A redesign prototype of Portal, the partner dashboard for The Orange Card's payment orchestration platform. It is static HTML, CSS and JS: no framework, and no build step apart from design tokens.

- **Preview:** open `index.html` in a browser. It links to the 16 dashboard pages, the sign-in page and the design system site (`design-system/preview/index.html`).
- **Continue the work:** read [`docs/HANDOFF.md`](docs/HANDOFF.md) for structure, rules, the shared API and page status, then [`docs/FRONTEND.md`](docs/FRONTEND.md) for the details.
- **Design system:** see [`design-system/README.md`](design-system/README.md) for tokens, components and how a token change spreads through the system.
- **Testing:** see [`docs/TESTING.md`](docs/TESTING.md).
- **Product context:** see [`PROJECT_DESCRIPTION.md`](PROJECT_DESCRIPTION.md). The previous version's screenshots are in `Last version design/`.

## Folder map

```
index.html            Review hub
docs/                 HANDOFF, FRONTEND, API, DESIGN-PROCESS, TESTING
design-system/        tokens/*.json, css/ (portal.css, components incl. avatar, column-filter, notifications, otp),
                      js/, preview/ (design system site: index.html, preview-*.js, preview.css)
pages/                16 dashboard pages (incl. notifications.html) plus login.html
  js/                 layout.js, notifications.js, notifications-page.js, create-payment.js, settings-otp.js,
                      one script per page, data/*.js sample data
tools/                check-page.js, check-overflow.js
archive/v0/           First prototype, for reference
```

## Commands

```bash
node design-system/scripts/build-tokens.mjs                                     # rebuild tokens after editing design-system/tokens/*.json
node tools/check-page.js "$PWD/pages/overview.html" /tmp/ov shot dark           # screenshot + console check (needs Playwright)
node tools/check-page.js "$PWD/pages/overview.html" /tmp/ov-m mobile shot       # same at iPhone 13 width
node tools/check-page.js "$PWD/design-system/preview/index.html#button" /tmp/ds # a design system page
node tools/check-overflow.js                                                    # 390px overflow on every dashboard page
```
