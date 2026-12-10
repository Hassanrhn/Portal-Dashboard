# Portal: handoff and build guide

Start here if you are continuing this project, whether you are a person or an AI tool such as Codex or AntiGravity.

## What this is

A static, dependency-free HTML/CSS/JS prototype of **Portal**, the partner dashboard of a payment orchestration platform. The client is The Orange Card.

- Product context: `PROJECT_DESCRIPTION.md`
- Previous version screenshots: `Last version design/`
- Visual reference: Figma file `Portal-Dashboard`, page *moodboard*

Open `index.html` in a browser. No build or server is needed.

## Folder map

```
index.html                   Review hub (links to every page and the design system site)
PROJECT_DESCRIPTION.md       Product, users, design review, IA, flows
docs/HANDOFF.md              This file
docs/FRONTEND.md             Frontend guide (components, JS API, patterns, responsive, a11y, security)
docs/API.md                  Backend API specification
docs/DESIGN-PROCESS.md       How the design was reached, round by round
docs/TESTING.md              The Playwright check script
                             The three team docs open from the review hub as standalone pages (no dashboard sidebar): pages/doc-product.html, doc-frontend.html, doc-backend.html
design-system/               Tokens, CSS components, shared JS (see design-system/README.md)
  tokens/*.json              Source of truth → run: node design-system/scripts/build-tokens.mjs
  css/portal.css             Single stylesheet entry
  css/components/*.css       One file per component, including avatar, column-filter, notifications, otp
  js/                        theme, icons, dom, components, patterns, lazy, shell
  preview/index.html         Design system site (#button, #table, #otp…)
  preview/preview-*.js       Gallery pages: kit (helpers), foundations, components, patterns
pages/                       One HTML file per screen (18 dashboard pages plus login.html)
  doc-*.html                 GENERATED from docs/*.md by tools/build-docs.mjs. Do not edit by hand
  js/doc-reader.js           Sticky table of contents with scrollspy (docs.html and doc-*.html)
  notifications.html         Full notifications list
  js/layout.js               Sidebar, app bar, Test strip, phone tab bar, ⌘K markup: the NAV config lives here
  js/notifications.js        Notification data, read state, header bell and panel (every dashboard page)
  js/notifications-page.js   Notifications page logic
  js/create-payment.js       Create payment pop-up (any [data-create-payment] button, i.e. the app bar "+")
  js/settings-otp.js         Settings → Security one-time passcodes
  js/data/*.js               Sample data per domain (replace with API calls)
  js/<page>.js               Page logic
  css/<page>.css             Optional page-only styles (tokens only)
  login.html                 ORIGINAL sign-in prototype. Do not restyle.
tools/check-page.js          Screenshot plus console and CSP error check
tools/check-overflow.js      Horizontal overflow check at 390px on every dashboard page
tools/build-docs.mjs         Markdown → doc pages, with flow diagrams. Run: node tools/build-docs.mjs
archive/v0/                  Old prototypes, for reference only
archive/v1-round11/          Frozen export of the round 11 version (pages, design system, docs). Do not edit
archive/v1-round12/          Frozen export of the round 12 version. Do not edit
```

## Rules (keep these)

1. **No hard-coded colours, sizes, radii or durations.** Use CSS variables from `design-system/css/tokens.css`. Add new values to `design-system/tokens/*.json` and rebuild.
2. **No shadows.** Use 1px borders and background steps. Overlays use a blurred backdrop.
3. **Sentence case.** No all-caps labels. Status is never colour-only; badges have text.
4. **Security (CSP is strict):**
   - No inline `<script>` or `<style>`, no `style=""` attributes, no `innerHTML`.
   - Build DOM with `Portal.el()`. Setting properties via `el.style.setProperty` in JS is fine.
   - No third-party URLs.
5. **Money:**
   - Decimal strings at the API boundary, shown with `Portal.fmt.money()`.
   - Right-aligned in tables with `num: true`.
   - Always shows its currency.
6. **IDs are copyable** (`Portal.copyable(id)`).
7. **Destructive actions** go in a `Portal.menu.button()` overflow and are confirmed with `Portal.confirm({ tone: 'danger' })`.
8. **Every data section is lazy:**
   - Put `data-lazy="name" aria-busy="true"` on the section.
   - Inside it, add a `data-skeleton` placeholder and a `data-lazy-content` wrapper.
   - Register it with `Portal.lazy.register(name, { fetch: () => Portal.request(data), render })`.
9. **Orange is for page-header actions only.** One `btn--primary` in `.page__actions` renders orange; every other `btn--primary` is graphite. Do not add Create payment to page headers: the app bar "+" covers it.
10. **Tables never stack.** They scroll sideways inside their card at ≤860px. Give number and date columns a filter so they get sort arrows.
11. **Theme lives in Settings → Appearance** (Light, Dark, System). Do not add theme switches to the sidebar or app bar.
12. **Forms with a save bar use `Portal.trackDirty`**, which also guards leaving with unsaved changes.
13. **Do not change** `pages/login.html`. Do not redesign `pages/overview.html` without design review.
14. **Card numbers, expiry and CVV** are shown only after an explicit action, hide again after 30 s and are never stored, logged or put in the URL (see the Overview cardholder panel).

## Page template

Copy `pages/transactions.html`. Keep the `<head>` exactly, including the CSP meta, and keep the script order:

```
theme.js (no defer) → icons → dom → layout → notifications → components → patterns → lazy → data → page.js → create-payment → shell
```

- `<body data-page="<id>">`, where the id matches `Portal.nav` in `pages/js/layout.js`.
- The body contains `<div class="app" data-app><div class="main"><main class="page" id="main">…</main></div></div>`. The layout script injects the sidebar, app bar, Test strip, tab bar and palette; `notifications.js` adds the bell.

## Shared JS API (window.Portal)

Full reference: `docs/FRONTEND.md` section 5.

| Helper | Use |
| --- | --- |
| `el(tag, {className,text,attrs,on,dataset}, children)` | Safe element builder |
| `iconEl(name, cls)` / `<i data-icon="name">` | Icons (list in `design-system/js/icons.js`) |
| `btn(label, {variant,size,iconName,iconOnly,onClick,attrs})` | Button. Variants `primary`, `neutral`, `ghost`, `danger` |
| `badge(status, label?)` | Status badge with tone mapping |
| `copyable(value, {mono,label})` | ID with copy button (check icon plus "Copied" bubble) |
| `copyText(text)` | Clipboard write with an `execCommand` fallback |
| `avatar({src,name,size})` | Round photo with initials fallback |
| `fmt.money/count/date/dateTime/time/relative/humanize` | Formatting |
| `codePanel(label, objectOrString)` / `jsonBlock(obj)` | Code / JSON viewer with copy |
| `request(value, {delay, fail})` | Simulated API latency. Replace with `fetch()` and allow the host in `connect-src` |
| `drawer.open({title, subtitle, leading, body, footer, footNote, modal})` | Side drawer, or a centred pop-up with `modal: true`; a bottom sheet on phones. Returns `{setBody, setFooter, setTitle, close, body, el}` |
| `confirm({title, message, details:[[k,v]], confirmLabel, tone})` | Returns a Promise of true or false |
| `leaveGuard()` | "Save changes before leaving?" Resolves `'save'`, `'leave'` or `'stay'` |
| `menu.button(items)` | Overflow menu. Items are `{label, icon, description, tone:'danger', onSelect}` or `'separator'` |
| `dataTable(host, {columns:[{label,render,num,filter,sort}], pageSize, empty, onRowClick, rowLabel})` | Table with column filters, sort arrows, pagination and empty state. Call `.setRows(rows)` |
| `downloadCsv(filename, [{label,value}], rows)` | CSV export, protected against formula injection |
| `fieldError(input, message)` | Inline validation message (pass `''` to clear) |
| `trackDirty(form, saveBar, {onSave})` | Save bar plus leave guard. Returns `{reset, sync, isDirty, save}` |
| `toast(message, {icon})` | Confirmation toast |
| `animateSwap(node)` | Fade-and-rise for content replaced in place |
| `showOnTop(node)` | Shows a floating layer in the top layer (above dialogs) |
| `optionIcon(option)` | Icon for a select option (flags, coin marks, card networks, line icons) |
| `lazy.register(name, {fetch, render})` / `lazy.reload(name)` | Lazy sections |
| `theme.setPreference('light'\|'dark'\|'system')` / `theme.preference()` | Theme preference (Settings → Appearance) |
| `notifications.all/unreadCount/setRead/markAll/onChange`, `notificationItem(n)` | Notifications store and row |
| `searchIndex = [{label, hint, run}]` | Adds items to the ⌘K palette on this page |
| `[data-segmented]`, `[data-tabs]`, `[data-disclosure]`, `[data-switch]`, `[data-copy]`, `[data-dialog-open]`, `[data-progress]` | Declarative components |

## CSS components (class names)

| Component | Classes |
| --- | --- |
| Layout | `page`, `page__head`, `page__sub`, `page__actions`, `stack`, `grid-2`, `appbar`, `tabbar` |
| Buttons | `btn` with `--primary` (graphite; orange inside `page__actions`), `--neutral`, `--ghost`, `--danger`, sizes `--sm/--lg/--xl/--icon`, `--block` |
| Cards and KPIs | `card`, `card__head`, `card__title`, `card__body`, `kpi-strip`, `kpi`, `delta--up/--down` |
| Tables | `table-card`, `toolbar`, `toolbar__search`, `toolbar__spacer`, `table-wrap`, `table`, `cell-sub`, `table__lead`, `pagination`, `column-sort`, `column-filter__*`, `chip--filter` |
| Forms | `field`, `field__label`, `field__help`, `field__row`, `input`, `textarea`, `select` (custom `cselect`), `check`, `radio-cards`, `radio-card`, `form-grid(--2)`, `input-affix` |
| Controls | `switch` (role="switch"), `segmented`, `tabs` / `tabs__tab` (role="tab"), `env-toggle` |
| Details | `kv` (dl), `rows` / `rows__item`, `timeline`, `code`, `chips` / `chip`, `amount-hero`, `note(--danger/--success)`, `banner`, `empty`, `avatar` |
| Overlays | `drawer`, `drawer--modal`, `dialog`, `menu`, `toast` |
| Feedback | `progress` / `progress__fill` (levels ok, warning, danger), `meter`, `bell`, `notif-panel`, `notif` |
| Settings | `settings`, `setting`, `setting__title/desc/control`, `save-bar`, `otp-steps`, `otp-key`, `otp-live`, `otp-codes` |
| Loading | `skeleton(--title/--figure/--text/--short/--pill/--bar/--block)`, `skeleton-list[data-rows]` |

## Page status

| Page | File | Status |
| --- | --- | --- |
| Overview | overview.html | Done: "Make the checkout yours" suggestion (dismissible), metrics, volume chart, cardholder cards panel (search, ← →, Copy, Freeze, show number, flip), routes, recent payments. Panel phone layout to design |
| Transactions | transactions.html | Done: Filters, column filters and sorting, CSV export, payment drawer (with completed time and Payment link & customer), refund, cancel (reference implementation). `?open=<requestId>` opens a payment |
| Payouts | payouts.html | Done: Balances, approval rule over 1,000, new payout with address validation |
| Payment links | payment-links.html | Done (round 12, v2): new link form, ready pop-up with copy per row, Copy all and Done, usage per link, payments per link with links to Transactions, Switch off / on |
| Checkout | checkout-design.html | Done (round 12, redesigned in v2): on-ramp flags and sessions, one Look and feel card in five steps (theme, corners, brand, card page, links), browser-framed live preview, collapsed server snippet, save bar |
| Refunds | refunds.html | Done: Refund history, refund-a-payment flow |
| Cardholders | cardholders.html | Done: KYC filters, profile drawer, freeze cards, add cardholder |
| Card orders | card-orders.html | Done: Status timeline, tracking, retry or cancel, new order |
| Issuers | issuers.html | Done: Connection status, "+n" chip lists, test connection, CARDS scope guidance |
| Reports | reports.html | Done: Exports, statements, reconciliation |
| API keys | api-keys.html | Done: Scopes (incl. Widget), allowed offerings (Unlimited, provider wildcards) at create and in the Edit allowed offerings side panel, reveal-once secret, rotate, revoke, ?scope=cards |
| Webhooks | webhooks.html | Done: Endpoints (max 10), status, presets, `*` and `object.*` wildcards, signing secret, deliveries, global delivery queue with filters and retry, test event |
| Event logs | event-logs.html | Done: API requests (masked key), live tail, events |
| Docs | docs.html | Done: Go-live checklist, Copy as Markdown, ForumPay guide (options, quote, cancel, withdrawal, fees, errors and retries, review checklist), widget guide, code tabs, API explorer (Test only). Sidebar group: API guide, Product, Frontend, Backend |
| Documentation | doc-product.html, doc-frontend.html, doc-backend.html | Done: standalone pages linked from the review hub only (not the dashboard sidebar); generated from `docs/DESIGN-PROCESS.md`, `docs/FRONTEND.md` and `docs/API.md` with flow diagrams; sticky TOC, Documents switcher |
| Team | team.html | Done: Members, roles, invites, permissions matrix |
| Settings | settings.html | Done: Organization, security (with one-time passcodes), checkout redirects, notifications, appearance (Light, Dark, System), save bar, leave guard |
| Notifications | notifications.html | Done: full list grouped by day, filters, mark read or unread, delete; bell in every app bar |
| Contact support | support.html | Done: New request, tickets, system status |
| Sign in | login.html | Original prototype; only a demo redirect and a smaller theme toggle were added |

18 dashboard pages plus sign in. This is Portal v2. Round 11 and round 12 are frozen in `archive/v1-round11/` and `archive/v1-round12/`. Every dashboard page has the app bar (with the "+" Create payment pop-up and the bell), the sidebar, and the tab bar on phones.

**Deep links:** `transactions.html?payment=<id>&status=&q=`, `payouts.html?payout=`, `refunds.html?refund=`, `cardholders.html?issuer=&kyc=&cardholder=`, `card-orders.html?new=1&cardholder=`, `api-keys.html?scope=cards`, `transactions.html?q=&range=0&open=<requestId>`, `reports.html?tab=statements`, `settings.html?tab=security`, `support.html?request=<id>`.

**Next steps:**
1. Wire `Portal.request()` to the real API, and add its host to CSP `connect-src`.
2. Replace `pages/js/data/*.js` with fetched data.
3. Add server security headers (see `design-system/README.md`).
4. Consider a real router or framework only if the page count keeps growing.

## Domain facts to keep consistent

- Base URL `https://pay-api.the-block.com`. Header `X-Api-Key: <keyId>.<secret>`. JSON only; money is a decimal string.
- Routes and providers:
  - Crossmint: card, `FIAT_CARD`
  - ForumPay: crypto, also payouts
  - Blockchain rail: stablecoin, `CRYPTO`
- Currencies: USD, USDC, USDT, AED.
- Offering id is `PROVIDER.PRODUCT.VARIANT.ACTION`, where ACTION is PAYIN, PAYOUT, CANCEL, REFUND or QUERY.
- Payment status: PENDING, PAID, FAILED, CANCELLED (plus refunded states).
- Card issuers: Axys, Hypercard, Interlace. Card access needs an API key with the `CARDS` scope.
- Card webhooks: `card_order.status_updated`, `cardholder.status_updated`.
- Webhooks: at most 10 endpoints, at most 5 delivery attempts, then dead-lettered.
- Roles: Admin, Developer, Finance, Viewer. Finance never sees API keys.
- Signed-in user: `pocket@pocket.com`. Partner: The Orange Card. Today is 27 Nov 2026 (UTC).

## Verify a page

Use the Playwright scripts described in `docs/TESTING.md` (needs `npm i -D playwright` and `npx playwright install chromium`):

```bash
node tools/check-page.js "$PWD/pages/transactions.html" /tmp/tx shot dark shot        # light and dark
node tools/check-page.js "$PWD/pages/transactions.html" /tmp/tx-m mobile shot         # iPhone 13 width
node tools/check-page.js "$PWD/pages/settings.html" /tmp/st 'click:#tab-security'     # click-through
node tools/check-page.js "$PWD/design-system/preview/index.html#button" /tmp/ds dark  # a design system page
node tools/check-overflow.js                                                          # 390px overflow, every dashboard page
node design-system/scripts/build-tokens.mjs                                           # after editing tokens/*.json
node tools/build-docs.mjs                                                             # after editing docs/*.md (commit the pages too)
```

Each `check-page.js` run must print `no errors`.
