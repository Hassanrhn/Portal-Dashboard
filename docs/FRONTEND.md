# Portal frontend guide

For the frontend team. This explains how the Portal prototype is built, the rules it follows, and how to extend it or connect it to the real API. Read `docs/HANDOFF.md` for the short version and page status, and `docs/API.md` for the backend contract.

Related: [how we designed Portal](DESIGN-PROCESS.md) and the [API specification](API.md). All three documents are also pages in Portal (Docs in the sidebar), built with `node tools/build-docs.mjs` (see [8.13](#813-documentation-pages-and-flow-diagrams)).

## Contents

1. [Architecture](#1-architecture)
2. [Folder structure](#2-folder-structure)
3. [Design tokens](#3-design-tokens)
4. [CSS component catalogue](#4-css-component-catalogue)
5. [JavaScript API (`window.Portal`)](#5-javascript-api-windowportal)
6. [Page template and script order](#6-page-template-and-script-order)
7. [Adding a new page](#7-adding-a-new-page)
8. [Patterns](#8-patterns)
   - [Lazy sections and skeletons](#81-lazy-sections-and-skeletons)
   - [Drawers and bottom sheets](#82-drawers-and-bottom-sheets)
   - [Tables](#83-tables)
   - [Forms and validation](#84-forms-and-validation)
   - [Copy and identifiers](#85-copy-and-identifiers)
   - [Toasts](#86-toasts)
   - [Menus and the right-click menu](#87-menus-and-the-right-click-menu)
   - [⌘K search](#88-k-search)
   - [Test and Live environment](#89-test-and-live-environment)
   - [Theme](#810-theme)
   - [Notifications](#811-notifications)
   - [One-time passcodes](#812-one-time-passcodes)
   - [Documentation pages and flow diagrams](#813-documentation-pages-and-flow-diagrams)
   - [Overview cardholder cards](#814-overview-cardholder-cards)
   - [Round 12 additions](#815-round-12-additions)
   - [Portal v2 changes](#816-portal-v2-changes)
9. [Responsive rules](#9-responsive-rules)
10. [Accessibility checklist](#10-accessibility-checklist)
11. [Security rules](#11-security-rules)
12. [Performance](#12-performance)
13. [Testing](#13-testing)
14. [Connecting the real API](#14-connecting-the-real-api)
15. [Coding conventions](#15-coding-conventions)
16. [Known limitations](#16-known-limitations)
17. [Changelog](#17-changelog)

---

## 1. Architecture

Portal is a set of static HTML pages with plain CSS and plain JavaScript. There is no framework, no bundler and no runtime dependency. Open `index.html` in a browser and every page works from the file system.

### Why no framework

- **Reviewable.** Designers, product and backend people can open any page and read its HTML, CSS and JS without installing anything.
- **Fast to change.** The prototype went through nine feedback rounds in a short time. A token or class change shows up on reload.
- **Strict CSP is easy.** With no inline scripts, no eval and no third-party code, the Content-Security-Policy can be `default-src 'none'` with only `'self'` added back.
- **No lock-in.** The production team can choose its framework later. The design system (tokens, CSS classes, behaviours) carries over unchanged.

### How it maps to a framework later

The prototype is already organised like a component library. Each piece has a CSS class family and, where it has behaviour, a `Portal.*` helper.

| Prototype | In a framework (React, Vue, Svelte…) |
| --- | --- |
| `design-system/tokens/*.json` → `tokens.css` | Keep as is. Import `tokens.css` once at the app root |
| `design-system/css/components/*.css` | Keep as global CSS, or move each file next to its component |
| `Portal.btn()`, `.btn--primary` | `<Button variant="primary">` |
| `Portal.badge(status)` | `<StatusBadge status>` |
| `Portal.copyable(id)` | `<Copyable value>` |
| `Portal.drawer.open({...})` | `<Drawer open title footer>` |
| `Portal.drawer.open({ modal: true, ... })` | `<Modal>` with the same head, body and foot (a bottom sheet on phones) |
| `Portal.trackDirty()`, `Portal.leaveGuard()` | A form-state hook plus a route-leave guard |
| `Portal.notifications` | A notifications store (query plus unread count) |
| `Portal.confirm({...})` | `useConfirm()` returning a promise |
| `Portal.menu.button(items)` | `<OverflowMenu items>` |
| `Portal.dataTable(host, { columns })` | `<DataTable columns rows filters>` |
| `Portal.lazy.register(name, {...})` | A data hook (`useQuery`) plus `<Skeleton>` while loading |
| `Portal.toast()` | Toast provider |
| `Portal.fieldError()` | Form library error display |
| `Portal.data.*` and `Portal.request()` | API client module |
| `pages/js/layout.js` (NAV config) | App shell and router config |
| `data-page` on `<body>` | Current route |
| Deep links (`?payment=req_…`) | Route or search params |

When porting, keep the markup each helper produces (class names, ARIA attributes, `data-*` hooks), so the CSS keeps working without change.

## 2. Folder structure

```
index.html                    Review hub: links to every page and the component gallery
README.md                     Entry point with links to all docs
PROJECT_DESCRIPTION.md        Product, users, design review, IA
docs/
  HANDOFF.md                  Short build guide, rules, page status
  API.md                      Backend API specification
  FRONTEND.md                 This file
  DESIGN-PROCESS.md           How the design was reached
  TESTING.md                  Playwright check script
design-system/
  tokens/
    primitives.json           Tier 1: raw values
    semantic.json             Tier 2: meaning, per theme (light and dark)
    components.json           Tier 3: per-component tokens
  scripts/build-tokens.mjs    JSON → css/tokens.css
  css/
    tokens.css                GENERATED. Do not edit
    portal.css                The only stylesheet pages link
    foundations/              fonts.css, base.css (reset, focus, scrollbars, animateSwap), typography.css
    components/               One file per component: button, input, switch, segmented, badge, avatar, card,
                              table, nav, feedback, dialog, chart, skeleton, logo, form-controls, tabs, toolbar,
                              column-filter, descriptions, settings, menu, drawer, notifications, otp
    layouts/app-shell.css     Sidebar, app bar, Test strip, page layout, phone tab bar
  js/
    theme.js                  Portal namespace, safe storage, theme preference and sidebar state before first paint
    icons.js                  Inline SVG icon set (line icons plus Visa, Mastercard, USDT, USDC, Google, GitHub marks)
    dom.js                    el(), btn(), badge(), copyable(), avatar(), fmt, codePanel(), request(), flags and countries
    components.js             Toast, segmented, disclosure, switch, copy (copyText), dialog, progress levels,
                              animateSwap, showOnTop, custom select with optionIcon
    patterns.js               Drawer and pop-up, confirm, menu, tabs, dataTable (column filters, sorting),
                              CSV, fieldError, trackDirty, leaveGuard
    lazy.js                   Lazy sections
    shell.js                  Sidebar toggle, environment, ⌘K palette, context menu
  fonts/                      Self-hosted Inter, JetBrains Mono, Archivo (SIL OFL)
  preview/
    index.html                Design system site: tokens, components and their states
    preview-kit.js            Page registry and helpers (page(), h.example, h.states, h.tokens, h.tune)
    preview-foundations.js    Colours, type, spacing, motion, icons, brand
    preview-components.js     One page per component
    preview-patterns.js       Forms, destructive actions, unsaved changes, responsive
    preview.js, preview.css   Site shell, routing (#button) and preview-only styles
pages/
  <page>.html                 One file per screen (18 dashboard pages plus login.html)
  notifications.html          Full notifications list
  css/<page>.css              Optional page-only styles (tokens only)
  js/layout.js                Sidebar, app bar, Test strip, phone tab bar, palette markup. NAV lives here
  js/notifications.js         Notification data, read state, the header bell and its panel (every dashboard page)
  js/notifications-page.js    Notifications page: groups by day, filters, mark read or unread, delete
  js/create-payment.js        Create payment pop-up for any [data-create-payment] button
  js/settings-otp.js          Settings → Security one-time passcodes (TOTP, backup codes, support code)
  js/<page>.js                Page logic
  js/data/*.js                Sample data per domain
  js/overview-data.js         Sample data for Overview (merges into Portal.data, does not replace it)
  js/overview-cards.js        Overview → Cardholder cards panel: search, ← →, flip, Copy, Freeze, eye
  js/payment-links.js         Payments → Payment links (round 12); data in js/data/payment-links.js
  js/checkout-design.js       Payments → Checkout design (round 12); data in js/data/checkout.js
  assets/avatars/             Sample avatar SVGs (see LICENSE.md there)
  login.html                  Original sign-in prototype (v0.14). Do not restyle
tools/
  check-page.js               Screenshot plus console and CSP error check
  check-overflow.js           Finds horizontal overflow at phone width on every dashboard page
archive/v0/                   v0.1 tokens and the first prototype, for reference only
archive/v1-round11/           Frozen export of the round 11 version. Do not edit
archive/v1-round12/           Frozen export of the round 12 version. Do not edit
```

## 3. Design tokens

### 3.1 Three tiers

| Tier | File | Contains | Example |
| --- | --- | --- | --- |
| 1. Primitives | `primitives.json` | Raw values: colour scales (neutral, slate, orange, blue, pink, green, red, amber, graphite), font sizes, weights, spacing, radii, motion | `color.orange.500 = #FF6F00` |
| 2. Semantic | `semantic.json` | Meaning, defined once for `light` and once for `dark`: `bg`, `border`, `text`, `action`, `accent`, `status`, `chart`, `code` | `action.primary-bg = {color.graphite.500}` |
| 3. Components | `components.json` | Per component and role: `focus`, `type`, `layout`, `control`, `button`, `input`, `nav`, `card`, `badge`, `table`, `switch`, `segmented`, `skeleton`, `progress`, `surface-raised`, `motion`, `drawer`, `scrollbar` | `button.header-bg = {color.orange.600}` |

Rules:

- Components reference semantic tokens or primitives, never raw values.
- Semantic tokens reference primitives. Both modes must define the same keys.
- CSS in `components/` and `pages/css/` uses only `var(--…)`. No hex values, pixel sizes, radii or durations.

### 3.2 The build script

```bash
node design-system/scripts/build-tokens.mjs
```

It reads the three JSON files and writes `design-system/css/tokens.css`:

- Tier 1 → `:root { --color-orange-500: #FF6F00; … }`
- Tier 2 → `:root, [data-theme="light"] { … }` and `[data-theme="dark"] { … }`
- Tier 3 → `:root { --button-primary-bg: var(--action-primary-bg); … }`

References (`{path.to.token}`) are written as `var(--path-to-token)`, not as copied values. The build fails on an unknown reference, a duplicate custom property name, or light and dark modes with different keys. Commit both the JSON and the generated `tokens.css`.

```flow
title: Token pipeline, from JSON to components
(Edit tokens/*.json) -> {primitives.json; semantic.json, light and dark; components.json} -> node design-system/scripts/build-tokens.mjs
[Every reference resolves?]
  |no| Build stops and names the problem -> @Edit tokens/*.json
  |yes| css/tokens.css, written as var() references
portal.css imports tokens.css -> Component and page CSS use var(--…) -> (Both themes update)
```

### 3.3 How a change propagates

```
primitives.json     color.graphite.500     = #45454D
semantic.json       action.primary-bg      = {color.graphite.500}
components.json     button.primary-bg      = {action.primary-bg}
button.css          .btn--primary { --_bg: var(--button-primary-bg) }

primitives.json     color.orange.600
components.json     button.header-bg       = {color.orange.600}
button.css          .page__actions .btn--primary { --_bg: var(--button-header-bg) }
```

- Change `color.graphite.500` and graphite primary and neutral buttons change in both themes.
- Change `action.primary-bg` and every primary action outside page headers changes.
- Change `button.header-*` and only the orange page-header actions change.
- Change `color.orange.500` and the accent (switches, sort arrows, unread dots, active nav icon) changes. Focus rings use `accent.ring`, an rgba value.
- Change `control.radius` and inputs and segmented controls follow. Buttons have their own `button.radius` (12px).

Because the output uses `var()`, you can try a value live in the browser's devtools on `:root`, or in the "Try a token change" panel of the design system site (`design-system/preview/index.html`), before editing JSON.

### 3.4 Light and dark

- The theme is `data-theme="light|dark"` on `<html>`.
- Only tier 2 changes between themes. Primitives and component tokens are the same in both.
- The dark palette is measured from the Gumloop references: dark greys with steps between background, surface and raised layers, not pure black.
- Primary buttons are graphite (`graphite.500`) with white text in both themes.
- Page-header actions are orange (`orange.600`) with white text in both themes, as the design asked. That is about 3.3:1, below AA for 13px text, so the labels are bold (700). Treat it as a known trade-off (see [Accessibility](#10-accessibility-checklist)).

### 3.5 Key values

| Token | Value |
| --- | --- |
| Body text | Inter 14px, line height 1.45 |
| Page title | 20px, medium |
| Labels | 13px; meta 12px |
| Mono | JetBrains Mono |
| Control heights | `control.height-sm/md/lg/xl` |
| Button | 12px radius, 4px lip, weight 700, 13px label |
| Sidebar width | 256px |
| App bar height | 56px |
| Page max width | 1120px |
| Page padding | 64px sides, 32px top (less on small screens) |
| Borders | 1px |
| Shadows | None |
| Scrollbars | 10px, thin, `scrollbar.*` tokens |

## 4. CSS component catalogue

Pages link one stylesheet: `design-system/css/portal.css`. It imports tokens, foundations, components and the layout in a fixed order.

| Component | File | Classes | Notes |
| --- | --- | --- | --- |
| Page layout | `layouts/app-shell.css` | `app`, `sidebar`, `main`, `appbar`, `appbar__toggle`, `crumbs`, `search-trigger`, `env-toggle`, `new-payment`, `env-strip`, `page`, `page__head`, `page__sub`, `page__actions`, `stack`, `grid-2`, `meter`, `tabbar`, `tabbar__item`, `tabbar--static` | `app.is-collapsed` or `html[data-sidebar="collapsed"]`; `app.is-nav-open` at ≤860px |
| Typography | `foundations/typography.css` | `t-title`, `t-heading`, `t-label`, `t-meta`, `u-mono`, `u-num`, `u-muted`, `u-sr-only` | `u-num` = tabular figures |
| Base | `foundations/base.css` | `is-swapping` | Reset, focus ring, reduced motion, scroll lock under dialogs, custom scrollbars on both axes |
| Button | `components/button.css` | `btn`, `btn--primary`, `btn--neutral`, `btn--danger`, `btn--ghost`, `btn--sm`, `btn--lg`, `btn--xl`, `btn--icon`, `btn--block`, `btn__kbd` | See [Buttons](#41-buttons) |
| Inputs | `components/input.css` | `input`, `textarea`, `select`, `input-group`, `input-affix`, `input--mono` | `aria-invalid="true"` shows the error state. 16px text at ≤600px |
| Form layout | `components/form-controls.css` | `field`, `field__label`, `field__help`, `field__error`, `field__row`, `form-grid`, `form-grid--2`, `check`, `radio-cards`, `radio-card`, `cselect`, `cselect__list`, `cselect__icon` | `cselect` is the custom select |
| Switch | `components/switch.css` | `switch` with `role="switch"`, `theme-switch` | `theme-switch` is used on the review hub only |
| Segmented | `components/segmented.css` | `segmented`, `segmented--sm`, `segmented__option`, `segmented__count` | Sliding indicator |
| Tabs | `components/tabs.css` | `tabs`, `tabs__tab` (`role="tab"`) | Underline indicator that scrolls with the tabs |
| Badge | `components/badge.css` | `badge`, `badge--success/warning/danger/info` | Always has text |
| Avatar | `components/avatar.css` | `avatar`, `avatar--sm/md/lg`, `avatar__img`, `avatar__initials` | Initials stay if the image fails |
| Card and KPI | `components/card.css` | `card`, `card__head`, `card__title`, `card__body`, `kpi-strip`, `kpi-strip--3`, `kpi`, `delta--up`, `delta--down`, `status-dot` | KPI status text is 16px |
| Table | `components/table.css` | `table-card`, `table-wrap`, `table`, `is-num`, `cell-sub`, `cell-actions`, `table__lead`, `pagination`, `column-sort`, `copy`, `copy__btn`, `amount__currency` | Scrolls sideways inside its card at ≤860px (`min-width: 640px`); never stacks |
| Column filter | `components/column-filter.css` | `column-filter__head`, `column-filter__trigger`, `menu.column-filter`, `column-filter__bar`, `chip--filter`, `chip__remove` | Popover form plus active-filter chips |
| Toolbar | `components/toolbar.css` | `toolbar`, `toolbar__search`, `toolbar__spacer`, `btn__dot` | Wraps; segmented scrolls on phones |
| Details | `components/descriptions.css` | `kv`, `rows`, `rows__item`, `timeline`, `timeline__item--success/warning/danger`, `code`, `chips`, `chip`, `chip--mono`, `amount-hero` | |
| Feedback | `components/feedback.css` | `note`, `note--danger`, `note--success`, `banner`, `empty`, `toast`, `toast-region`, `progress`, `progress__fill` | Progress fill levels `ok`, `warning`, `danger` |
| Dialog | `components/dialog.css` | `dialog`, `dialog__head`, `dialog__body`, `dialog__foot`, `cmd` (palette) | Native `<dialog>`; a bottom sheet at ≤600px (not the palette) |
| Drawer | `components/drawer.css` | `drawer`, `drawer--modal`, `drawer__head`, `drawer__body`, `drawer__foot`, `drawer__section`, `confirm__details` | Side drawer or centred pop-up; bottom sheet at ≤600px |
| Menu | `components/menu.css` | `menu`, `menu__item`, `menu__item--danger`, `menu__sep`, `menu__desc`, `context-anchor` | Top layer. Action menus dock to the bottom at ≤600px; `cselect__list` stays under its field |
| Navigation | `components/nav.css` | `nav`, `nav__item`, `nav__group`, `nav__section`, `nav__label` | `[data-tooltip]` when collapsed |
| Notifications | `components/notifications.css` | `bell`, `bell__count`, `notif-panel`, `notif`, `notif--compact`, `notif__icon--success/warning/danger`, `notif-list`, `notif-group`, `notif-row` | Bell rings while unread, once more on hover |
| One-time passcodes | `components/otp.css` | `otp-steps`, `otp-key`, `otp-live`, `otp-live__code`, `otp-live__track`, `otp-live__bar`, `otp-codes`, `is-expired` | Countdown bar reads `--left` (1 → 0) |
| Settings | `components/settings.css` | `settings`, `setting`, `setting__title`, `setting__desc`, `setting__control`, `save-bar` | |
| Skeleton | `components/skeleton.css` | `skeleton`, `skeleton--title/figure/text/short/pill/bar/block`, `skeleton-list[data-rows]` | |
| Chart | `components/chart.css` | `chart__line`, `chart__area`, `chart__grid`, `chart__axis`, `chart__cursor`, `share__*` | |
| Logo | `components/logo.css` | `logo`, `logo__word`, `logo__bold`, `logo__light`, `logo-sub`, `logo-mark` | "Digital Assets Center": text only, one line, Archivo at 125% width. Size with `--logo-size` (13px in the sidebar, 12px in the document bar on phones). `logo-sub` is the partner line (partner logo `logo-sub__mark`, then "Niwan · Partner ID #126751"), driven by `PARTNER` in `layout.js`; `logo-mark` is the plain "D" of the collapsed sidebar |

Every component and its states (hover, focus, pressed, disabled, error, loading, empty) is shown on the design system site (`design-system/preview/index.html`).

### 4.1 Buttons

Tactile style: a solid fill, a 4px darker lip (`button.lip`), a 12px radius (`button.radius`) and bold labels (weight 700). On press the lip collapses and the button moves down by the same amount, so nothing around it shifts. Ghost buttons have no lip and scale to 0.97 instead.

| Variant | Class | Look | Use |
| --- | --- | --- | --- |
| Primary | `btn--primary` | Graphite, white text | The main action in drawers, pop-ups, dialogs, filters and the save bar |
| Header action | `btn--primary` inside `.page__actions` | Orange (`button.header-*`), white text | The page's main action. The only orange buttons in the app. One per page |
| Neutral | `btn--neutral` | Graphite, white text | Create payment: the icon-only "+" in the app bar and the final "Create …" step |
| Secondary | `btn` | Surface with a border and a grey lip | Everything else |
| Ghost | `btn--ghost` | No fill, no lip | Low-emphasis actions, icon buttons in bars |
| Danger | `btn--danger` | Red | Destructive confirms only |

- `btn--neutral` inside `.page__actions` also turns orange, but no page puts one there.
- At ≤600px, a button with an icon inside `.page__actions`, `.card__head`, `.toolbar` or `.appbar` drops its visible label and becomes a square icon button. The label stays in the accessibility tree, so always keep a text label or `aria-label`.
- Loading: `aria-busy="true"` hides the label and shows a spinner without changing the width.

### 4.2 Page header

`.page__head` has the title and description on the left and `.page__actions` on the right, vertically centred, never wrapping on desktop. On phones the actions stay opposite the title as square icon buttons. Create payment is not repeated in page headers; it lives in the app bar.

The Docs page's contents list sticks 24px below the app bar (`top: calc(var(--layout-appbar-height) + var(--space-24))`).

### 4.3 App bar and sidebar

The app bar (`layout.js`) holds, from left to right:

1. The sidebar toggle (`.appbar__toggle`): a panel icon on desktop that collapses the sidebar to icons, and a hamburger at ≤860px that opens the sidebar as a drawer.
2. Breadcrumbs (section › page; the section hides at ≤600px).
3. Search (⌘K): a 240px trigger on desktop, labelled on tablets, icon-only on phones.
4. The notifications bell (`notifications.js`).
5. The Test mode switch: "Test mode", or "Test" on phones.
6. An icon-only "+" (`btn--neutral new-payment`, `aria-label="New payment"`) that opens the Create payment pop-up.

The sidebar has the Digital Assets Center wordmark, the navigation (Payments: Transactions, Payment Links, Checkout, Payouts, Refunds; Cards; Partner Balance; Reports; Developers), a footer with Invite your team, Settings and Contact support, and the signed-in user with Log out (asks "Log out?" first). The partner line and the API requests meter were removed in round 13; the `.meter` component stays in the design system. There is no theme switch and no workspace or environment block in the sidebar.

- `theme.js` sets `html[data-sidebar="collapsed"]` from storage before first paint, so moving between pages never animates the sidebar. The CSS keys off `.app:is(.is-collapsed, [data-sidebar="collapsed"] *)`.
- Collapsed, items are 40px squares with a tooltip from `data-tooltip` on hover and focus.
- On phones and tablets the current menu item uses the text colour, not orange.

### 4.4 Usage meter

`[data-progress="0-100"]` sets the fill width and `data-level`: `ok` (green, under 75%), `warning` (orange, 75–89%) and `danger` (red, 90% and above), from `progress.fill-ok`, `progress.fill-warning` and `progress.fill-danger`. Inside a `.meter`, the numbers take the warning or danger text colour too. The sidebar meter shows API requests (18.6k of 20.0k, so red).

## 5. JavaScript API (`window.Portal`)

All helpers live on `window.Portal`. They build DOM with `createElement` and `textContent` only.

### 5.1 DOM and formatting (`dom.js`)

```js
Portal.el(tag, { className, text, attrs, on, dataset }, children)
```

Builds an element. `children` may be nodes, strings or falsy values (skipped). Attributes with `false`, `null` or `undefined` are skipped; `true` sets an empty attribute.

```js
const row = Portal.el('li', { className: 'rows__item' }, [
  Portal.el('span', { className: 'u-mono', text: 'payment.created' }),
  Portal.badge('delivered'),
]);
```

| Helper | Signature | Returns |
| --- | --- | --- |
| `iconEl` | `(name, className?)` | `<svg>`. Names are in `design-system/js/icons.js` |
| `btn` | `(label, { variant, size, iconName, iconOnly, onClick, attrs })` | `<button type="button">`. `variant`: `primary`, `neutral`, `ghost`, `danger`. `iconOnly` sets `aria-label` |
| `badge` | `(status, label?)` | Badge with the tone for that status (see `STATUS_TONE` in `dom.js`) |
| `copyable` | `(value, { mono = true, label = 'Copy' })` | Value plus copy button |
| `avatar` | `({ src, name, size: 'sm' \| 'md' \| 'lg' })` | Round photo with initials underneath. Decorative: show the name next to it |
| `fmt.money` | `(decimalString)` | `"1,850.75"` |
| `fmt.count` | `(n)` | `"13,300"` |
| `fmt.date` / `dateTime` / `time` | `(iso)` | UTC formatting |
| `fmt.relative` | `(iso, now?)` | `"14 min ago"`, `"yesterday"` |
| `fmt.humanize` | `(snake_case)` | `"Awaiting approval"` |
| `jsonBlock` | `(object)` | `<pre>` with coloured tokens |
| `codePanel` | `(label, objectOrString)` | Code block with a header and copy button |
| `request` | `(value, { delay, fail })` | Promise that resolves with `value` after a delay. Stand-in for `fetch` |
| `flag` / `flagEmoji` | `(countryCode)` | Flag emoji with an accessible name / the bare emoji |
| `countries` | array | `{ code, name, dial, flag }` |

### 5.2 Components (`components.js`)

| Helper or hook | Use |
| --- | --- |
| `Portal.toast(message, { icon, duration })` | Transient confirmation in a polite live region. At most three at once |
| `[data-segmented]` | Segmented control. Emits `segmented:change` with `detail.value`. `el.portalSelect(value)` sets it without an event |
| `[data-disclosure]` + `aria-controls` | Expand and collapse (nav groups) |
| `[data-switch]` | Switch. Emits `switch:change` with `detail.checked` |
| `[data-copy="value"]` | Copies on click. The icon swaps to a check, a "Copied" bubble shows above icon buttons, a text label reads "Copied", and a toast confirms. `data-copy-toast` overrides the message (use it for secrets and long values) |
| `Portal.copyText(text)` | Clipboard write. Falls back to a hidden text area and `execCommand('copy')` where the Clipboard API is blocked (sandboxed frames). Resolves `true` or `false` |
| `[data-dialog-open="id"]`, `[data-dialog-close]` | Open and close a native `<dialog>`. Backdrop click and Esc close it with an exit animation |
| `Portal.dialog.open(dialog)` / `.close(dialog)` | Same, in code |
| `[data-progress="0-100"]` | Progress fill and level (`ok`, `warning` at 75%, `danger` at 90%) |
| `Portal.animateSwap(node)` | A short fade-and-rise (`.is-swapping`) for content replaced in place |
| `Portal.chipList(items, { max, mono, title })` | v2. One-line chip list: the first `max` items as chips, then a `+n` button. Hover, focus or click opens a small list of the rest (`.chip-pop`, in the top layer); Esc, scroll or a click elsewhere closes it, and clicks never reach the row. Items are strings or `{ text, title }`. Used for issuer currencies and events, webhook events, key scopes and allowed offerings |
| `Portal.showOnTop(node)` | Appends a floating layer to `<body>` and shows it as a `popover`, so it sits in the top layer above open dialogs and drawers. Used by dropdown lists, menus, column-filter popovers and the notifications panel |
| `Portal.optionIcon(option)` | The icon for an `<option>`: a flag for USD, AED, EUR, GBP, SAR; the USDT or USDC mark; Visa or Mastercard for issuers (Axys, Hypercard, Interlace); line icons for routes, methods, networks, support topics, roles and report types. `data-icon="name"` or `data-flag="AE"` override it |
| `Portal.initComponents(scope)` | Initialise the above inside new markup |
| `Portal.enhanceSelects(scope)` | Replace `select.select` elements with the custom dropdown. Runs on load and when new selects appear. `data-native` opts out |

### 5.3 Patterns (`patterns.js`)

```js
const drawer = Portal.drawer.open({ title, subtitle, leading, body, footer, footNote, onClose, modal });
drawer.setBody(nodes); drawer.setFooter(nodes, note); drawer.setTitle(text); drawer.close(); drawer.body; drawer.el;
```

`modal: true` opens the same head, body and foot as a centred pop-up instead of a side drawer. Both become a bottom sheet at ≤600px. `setBody` animates with `animateSwap` when it replaces content. `leading` puts a node (an avatar) before the title.

```js
const ok = await Portal.confirm({
  title: 'Revoke Production checkout?',
  message: 'Requests using this key will fail immediately. This cannot be undone.',
  details: [['Key ID', 'pk_live_…94f2a'], ['Environment', 'Live']],
  confirmLabel: 'Revoke key', cancelLabel: 'Keep key', tone: 'danger',
});
```

With `tone: 'danger'` focus starts on Cancel, so Enter does not destroy anything.

```js
Portal.menu.button([
  { label: 'Rotate secret', icon: 'rotate', description: 'Old secret works for 24 hours more', onSelect: rotate },
  'separator',
  { label: 'Revoke', icon: 'trash', tone: 'danger', onSelect: revoke },
], 'Actions for Production checkout');
```

`items` can also be a function, evaluated each time the menu opens. `Portal.menu.open(anchor, items)` and `Portal.menu.close()` work with any anchor.

```js
const table = Portal.dataTable(host, { columns, pageSize, empty, onRowClick, rowLabel });
table.setRows(rows); table.setEmpty(empty); table.refresh(); table.clearColumnFilters(); table.rows;
```

See [Tables](#83-tables).

| Helper | Use |
| --- | --- |
| `Portal.downloadCsv(filename, [{ label, value }], rows)` | Builds a CSV in the browser, quotes every cell and neutralises formula injection |
| `Portal.fieldError(input, message)` | Shows or clears (`''`) an inline error, sets `aria-invalid` and `aria-describedby`. Returns `true` when valid |
| `Portal.trackDirty(form, saveBar, { onSave })` | Shows the save bar while the form differs from the saved state, and guards leaving the page (see [Forms](#84-forms-and-validation)). `onSave` can return `false` to stop. Returns `{ reset, sync, isDirty, save }` |
| `Portal.leaveGuard()` | "Save changes before leaving?" dialog. Resolves `'save'`, `'leave'` or `'stay'` |
| `Portal.initTabs(scope)` | Underline tabs. Emits `tabs:change`. `list.portalSelect(value)` |

### 5.4 Shell and other modules

| Helper | File | Use |
| --- | --- | --- |
| `Portal.theme.preference()`, `.setPreference('light' \| 'dark' \| 'system')` | `theme.js` | The saved preference (Settings → Appearance). `system` is the default and follows the OS live |
| `Portal.theme.get()`, `.set(theme, { animate, persist })`, `.toggle()` | `theme.js` | The applied theme. `persist: false` previews without saving |
| `Portal.store.get(key)`, `.set(key, value)` | `theme.js` | `localStorage` wrapper for UI preferences, never throws |
| `Portal.env.get()`, `.set('live' \| 'test', { announce })` | `shell.js` | Environment |
| `Portal.setNavOpen(open)` | `shell.js` | Opens or closes the sidebar drawer (≤860px). The tab bar's More uses it |
| `Portal.searchIndex = [{ label, hint, group, icon, run }]` | page scripts | Records for the ⌘K palette |
| `Portal.lazy.register(name, { fetch, render })`, `.reload(name)` | `lazy.js` | Lazy sections |
| `Portal.nav` | `layout.js` | The navigation config |
| `Portal.notifications` | `notifications.js` | `all()`, `unreadCount()`, `setRead(id, read = true)`, `markAll()`, `onChange(fn)` |
| `Portal.notificationItem(n, { compact })` | `notifications.js` | One notification row (panel, sheet and page) |
| `Portal.createPayment()` | `create-payment.js` | Opens the Create payment pop-up |
| `Portal.data` | data files | Sample data (to be replaced) |

## 6. Page template and script order

Copy `pages/transactions.html`. Keep the `<head>` as it is.

```html
<!doctype html>
<html lang="en" data-theme="light" data-env="live">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'">
  <meta name="referrer" content="no-referrer">
  <meta name="robots" content="noindex, nofollow">
  <title>Transactions · Portal</title>
  <link rel="stylesheet" href="../design-system/css/portal.css">
  <script src="../design-system/js/theme.js"></script>
  <script src="../design-system/js/icons.js" defer></script>
  <script src="../design-system/js/dom.js" defer></script>
  <script src="js/layout.js" defer></script>
  <script src="js/notifications.js" defer></script>
  <script src="../design-system/js/components.js" defer></script>
  <script src="../design-system/js/patterns.js" defer></script>
  <script src="../design-system/js/lazy.js" defer></script>
  <script src="js/data/payments.js" defer></script>
  <script src="js/transactions.js" defer></script>
  <script src="js/create-payment.js" defer></script>
  <script src="../design-system/js/shell.js" defer></script>
</head>
<body data-page="transactions">
<div class="app" data-app>
  <div class="main">
    <main class="page" id="main">…</main>
  </div>
</div>
</body>
</html>
```

Script order and why:

| Order | Script | Why here |
| --- | --- | --- |
| 1 | `theme.js` (no `defer`) | Sets `data-theme` before first paint, so there is no flash |
| 2 | `icons.js` | `Portal.icon` is needed by everything below |
| 3 | `dom.js` | `Portal.el`, `btn`, `badge` |
| 4 | `layout.js` | Injects sidebar, app bar, Test strip, tab bar and palette markup before components initialise |
| 5 | `notifications.js` | Adds the bell to the app bar (needs `.appbar`). Its panel uses `showOnTop` and `drawer` at click time |
| 6 | `components.js` | Initialises segmented controls, switches, selects and progress, also in the injected shell |
| 7 | `patterns.js` | Drawer, confirm, menu, tables, trackDirty, leaveGuard |
| 8 | `lazy.js` | Must exist before page scripts register sections |
| 9 | `data/*.js` | Sample data. `refunds.js` and `reports.js` need `payments.js` first |
| 10 | `<page>.js` | Page logic (Settings also loads `settings-otp.js` here) |
| 11 | `create-payment.js` | The app bar's "+" works on every page |
| 12 | `shell.js` | Last: wires the sidebar toggle, environment, palette (reads `Portal.searchIndex`) and context menu |

`defer` keeps the order and runs scripts after parsing. Page CSS, if any, goes in a second `<link>` after `portal.css`.

```flow
title: Page boot and script order
(HTML parsing starts) -> theme.js sets data-theme and data-sidebar -> First paint: themed page skeleton
|deferred, in order| icons.js -> dom.js -> layout.js injects the shell -> notifications.js adds the bell
components.js -> patterns.js -> lazy.js -> data/*.js -> page.js registers lazy sections
create-payment.js -> shell.js wires the sidebar, environment and ⌘K -> (Page ready)
```

## 7. Adding a new page

Example: a "Disputes" page under Payments.

1. **Copy** `pages/transactions.html` to `pages/disputes.html`. Change `<title>` to `Disputes · Portal` and `data-page="disputes"`.
2. **Add it to the nav** in `pages/js/layout.js`:
   ```js
   { id: 'disputes', label: 'Disputes', href: 'disputes.html' },
   ```
   inside the `payments` group's `children`. The breadcrumb, sidebar highlight, tooltip and ⌘K "Go to" entry follow automatically.
3. **Write the head** of the page: one `h1.t-title`, one `page__sub` sentence, and at most one `btn--primary` in `page__actions` (it renders orange). Do not add a Create payment button.
4. **Add a lazy section** for each block of data (see [8.1](#81-lazy-sections-and-skeletons)).
5. **Add sample data** in `pages/js/data/disputes.js`, deterministic (seeded random), and add its endpoint to `docs/API.md`.
6. **Write** `pages/js/disputes.js` in an IIFE with `'use strict'`. Use `Portal.dataTable`, `Portal.drawer`, `Portal.confirm`. Add records to `Portal.searchIndex`. Support a deep link (`?dispute=`). If the page belongs in a tab bar section, check `sectionOf()` in `layout.js`.
7. **Page styles** only if needed, in `pages/css/disputes.css`, using tokens only.
8. **Link it** from `index.html` (the review hub).
9. **Check** with `tools/check-page.js` (light, dark, mobile) and `tools/check-overflow.js` (add the page name to its list).
10. **Update** the page status table in `docs/HANDOFF.md`.

## 8. Patterns

### 8.1 Lazy sections and skeletons

Every block of data on a dashboard page is a lazy section:

```html
<section class="card table-card" data-lazy="disputes" aria-busy="true" aria-label="Disputes">
  <div class="toolbar">…filters…</div>
  <div data-skeleton class="skeleton-list" data-rows="8"></div>
  <div data-lazy-content data-table></div>
</section>
```

```js
Portal.lazy.register('disputes', {
  fetch: () => Portal.request(Portal.data.disputes),
  render: (rows, section) => table.setRows(rows),
});
// After a filter that needs new data from the server:
Portal.lazy.reload('disputes');
```

- A section starts loading when it comes within 120px of the viewport.
- The skeleton has the shape of the content (KPI figures, chart block, table rows), so nothing jumps when data arrives.
- Before any of this, the whole page has a boot skeleton. Until `layout.js` mounts the sidebar and app bar, `app-shell.css` reserves their space, hides `.page` and shows a pulsing title and two cards (`.main:not(:has(> .appbar))::after`). Pages never flash half-built layout while navigating.
- Content fades in, then `render` runs, so charts can measure their size.
- A failed `fetch` shows "This section didn't load." with Try again, not an empty card.
- `aria-busy` tells screen readers the section is loading.
- An empty `.skeleton-list` is filled with `data-rows` row skeletons automatically.

```flow
title: Lazy section lifecycle
(Page loads) -> Skeleton shows, aria-busy is true
[Within 120px of the viewport?]
  |not yet| Wait for scroll -> @Within 120px of the viewport?
  |yes| fetch() runs
[Fetch succeeded?]
  |yes| Content fades in -> render(data, section) -> (aria-busy removed)
  |no| This section didn't load, with Try again -> |Try again| @fetch() runs
|filter or environment change| Portal.lazy.reload(name) -> @Skeleton shows, aria-busy is true
```

### 8.2 Drawers and bottom sheets

Detail views and multi-step forms open in a drawer. Pages never navigate away for details, so the list keeps its filters and scroll position.

| Shape | Call | Use |
| --- | --- | --- |
| Side drawer | `Portal.drawer.open({ … })` | Record details and long forms: payment, refund, payout, cardholder, card order, endpoint |
| Pop-up | `Portal.drawer.open({ modal: true, … })` | Short focused flows: Create payment, OTP setup, backup codes, support code |
| Bottom sheet | Automatic at ≤600px | Both of the above on phones |

```flow
title: Drawer, pop-up or bottom sheet
(Something needs an overlay)
[What kind of task?]
  |details or a long form| Side drawer: drawer.open()
  |short and focused| Pop-up: drawer.open({ modal: true })
  |a yes or no question| Portal.confirm() dialog
[Screen 600px or narrower?]
  |yes| Bottom sheet; drag the header down to close
  |no| Side panel or centred pop-up over a blurred backdrop
(Esc, the close button or the backdrop closes it)
```

- Desktop: a right side panel, or a centred pop-up, over a blurred backdrop.
- At ≤600px: a bottom sheet with a grab handle. Dragging its header down more than 90px closes it. The body never scrolls sideways: children shrink (`min-width: 0`), and code and tables scroll inside themselves.
- Esc, the close button and a backdrop click close it, with an exit animation (none with reduced motion).
- Multi-step flows (create payment: details → review → created; refund; new payout; new card order; OTP setup) replace the body and footer with `setBody` and `setFooter` in the same drawer. The change animates with `animateSwap`. The footer has Back or Cancel on the left and one primary action on the right.
- Footers hold actions; destructive ones (Cancel payment) use `btn--danger` and go through `Portal.confirm`.
- Dropdowns, menus and filter popovers opened inside a drawer render in the top layer (`showOnTop`), so they appear above it.

### 8.3 Tables

```js
const table = Portal.dataTable(document.querySelector('[data-table]'), {
  pageSize: 12,
  onRowClick: openPayment,
  rowLabel: (p) => `payment ${p.id}`,
  empty: { icon: 'search', title: 'No payments match these filters', text: 'Try a wider date range or clear the filters.', action: Portal.btn('Clear filters', { onClick: clearFilters }) },
  columns: [
    { label: 'Request ID', filter: { type: 'text', value: (p) => p.id }, render: (p) => Portal.copyable(p.id, { label: 'Copy request ID' }) },
    { label: 'Status', filter: { type: 'options', value: (p) => p.status }, render: (p) => Portal.badge(p.status) },
    { label: 'Amount', num: true, filter: { type: 'number', value: (p) => p.amount }, render: (p) => amountCell(p) },
    { label: 'Date', num: true, filter: { type: 'date', value: (p) => p.created }, render: (p) => Portal.fmt.dateTime(p.created) },
  ],
});
table.setRows(rows);
```

**Columns.** `label`, `render(row)` (returns a node or string), `num: true` for right-aligned tabular numbers, `className` (for example `cell-actions`), `filter` and `sort`.

**Toolbar filters** (search, segmented status, selects, date range) live in the page's `.toolbar`. The page filters the rows and calls `setRows`. Counts on segments are computed with all other filters applied.

**Column filters.** A column with `filter` gets a filter button in its header.

| `filter.type` | Form | Chip text |
| --- | --- | --- |
| `text` | "Contains" input | `Reference: contains "ORD-104"` |
| `number` | Min and max | `Amount: 10 – 100` |
| `date` | From and to, with presets Today, Last 7 days, Last 30 days | `Created: Nov 1 – Nov 26` |
| `options` | Checkboxes with counts, built from the data or `filter.options` | `Status: Paid, Failed` |

- `filter.value(row)` returns the raw value to test. `filter.label(value)` names options (for example country codes to names). `filter.placeholder` sets the hint.
- Active column filters show as removable chips above the table, combine with AND, and work on top of the toolbar filters.
- Option counts reflect the other active filters, so users don't pick a value that returns nothing.
- When column filters remove every row, the empty state says so and offers "Clear column filters".
- Filter popovers render in the top layer. On phones they dock to the bottom like other action menus.
- With the real API, these map to query parameters such as `amount_min`, `created_from` and `status=paid,failed` (see `docs/API.md` section 4.3).

**Sorting.** Every column with a `number` or `date` filter is sortable. Any other column opts in with `sort: (row) => value`.

- The header shows an arrow button: ↕ unsorted, ↑ ascending, ↓ descending. A click cycles ascending → descending → original order.
- `th[aria-sort]` is `none`, `ascending` or `descending`.
- Sorting runs after column filters and before pagination. With the API it maps to `sort=amount` or `sort=-amount`.

**Pagination** shows "1–12 of 64" and Page n of m. **Rows** with `onRowClick` are focusable and open with Enter. Clicks on buttons, links, inputs and selects inside a row do not open it, so copying an ID never opens the drawer. Rows fade in when the page or filters change.

**Phones and tablets.** At ≤860px a table keeps its columns and scrolls sideways inside its card (`.table-wrap`, table `min-width: 640px`). The page itself never scrolls sideways. There is no stacked label and value layout; header filters and sort arrows work at every size.

**Empty states** always say what happened and what to do next, with an action when there is one ("Create key", "Add endpoint", "Clear filters").

**CSV export** uses the rows after filtering (`table.rows` for toolbar filters).

### 8.4 Forms and validation

- Every input has a visible `<label>` (`field__label`) and a placeholder showing a realistic example (`ORD-10493`, `25.00`, `TQn9Y…`).
- Help text (`field__help`) states the rule before the user types ("Letters, numbers, - and _ only").
- Validate on submit (Review, Save), not on every keystroke. Use `Portal.fieldError(input, message)`; when anything fails, focus the first `[aria-invalid="true"]`.
- Messages say what to do: "Enter an amount like 25.00.", "The minimum for this offering is 5.00 USDT.", "This is not a valid TRC20 address."
- Money inputs use `inputmode="decimal"`, `u-num`, a `maxlength`, and keep the value as a string.
- Money-moving and destructive forms end in a review step or a `Portal.confirm` that repeats the amount, currency, destination and environment.
- Settings use one form across tabs with `Portal.trackDirty` and a save bar. Save validates every tab and jumps to the first tab with an error.
- **Unsaved changes.** While a tracked form is dirty, `trackDirty` intercepts in-app link clicks and shows `Portal.leaveGuard()`: Save and leave, Leave without saving, or Stay on page. Save runs the same validation as the save bar. Links with `target="_blank"`, Ctrl or ⌘ clicks and `#` links pass through. Reloading or closing the tab uses the browser's `beforeunload` prompt.
- Fields use 16px text at ≤600px, so iOS does not zoom on focus.
- The rules are listed in `docs/API.md` section 11; the server repeats them.

### 8.5 Copy and identifiers

- Every ID (request, refund, payout, cardholder, order, key, endpoint, delivery, batch, ticket) uses `Portal.copyable(id, { label })`.
- On click the icon swaps to a green check for 1.6 seconds, a small "Copied" bubble shows above icon buttons (a text button's label reads "Copied"), and a toast says "Copied req_8f3a91c2e7". Values over 40 characters toast "Copied to clipboard", so secrets and URLs are not echoed on screen.
- Use `data-copy-toast` for a custom message.
- Copy buttons do not stop the click, so one shared handler serves every `[data-copy]`. Table rows ignore clicks on buttons, so copying in a row does not open the drawer.
- `Portal.copyText` falls back to `execCommand('copy')` where the Clipboard API is blocked. If both fail, the toast says to select the text instead.

### 8.6 Toasts

`Portal.toast(message, { icon })` confirms an action that succeeded: "Payment cancelled", "Refund sent", "Key renamed". Rules:

- Past tense, short, sentence case, no exclamation marks.
- Do not toast errors that need action; show them inline. Use the `alert` icon for warnings that need no action ("Copy is blocked in this browser").
- Toasts announce through a polite live region and do not take focus.

### 8.7 Menus and the right-click menu

- Row actions go in an overflow menu (`Portal.menu.button`), one per row, not in a row of buttons. Destructive items are last, after a separator, in red, and always confirmed.
- Menus open with Enter or Space, move with arrow keys, close with Esc or Tab, and return focus to the trigger.
- Menus render in the top layer (`showOnTop`). At ≤600px action menus dock to the bottom as sheets; dropdown lists (`.cselect__list`) open directly under their field.
- **Right-click menu.** `shell.js` replaces the browser menu on dashboard pages with a menu that depends on what was clicked. Only the most relevant items show; the first matching target wins:

  | Target | Items |
  | --- | --- |
  | Selected text | Copy, Search for "…" |
  | Table row | Open details (clickable rows), Copy ID, Copy reference, Copy row |
  | Table header | Filter column |
  | Copyable value | Copy |
  | Link | Open in new tab, Copy link |
  | Elsewhere | New payment, Search, Copy page link |

  Inputs, text areas and editable content keep the native menu (paste, spellcheck). Shift + right-click opens the native menu anywhere. There is no theme item.

### 8.8 ⌘K search

- ⌘K or Ctrl+K, or the search button in the header, opens the palette.
- It lists, in order: records the page adds to `Portal.searchIndex`, every sidebar page ("Go to"), and actions (toggle dark mode, switch environment). The dark mode action saves an explicit light or dark choice, like picking it in Settings.
- Add records like this:
  ```js
  Portal.searchIndex = payments.slice(0, 40).map((p) => ({
    label: p.id, hint: `${p.ref} · ${p.amount} ${p.currency}`, group: 'Payments', icon: 'payments', run: () => openPayment(p),
  }));
  ```
- Matching is a case-insensitive "contains" on label and hint, top 12 results.
- With the backend, replace the per-page index with `GET /search` (debounced, see `docs/API.md` 8.17), keeping pages and actions local.

### 8.9 Test and Live environment

- The header's Test mode switch sets `data-env="test|live"` on `<html>` and stores it per browser (`portal:env`).
- In Test mode, a strip under the app bar says "Test mode: test data only. No real money moves." CSS keys off `[data-env="test"]`.
- Pages read it with `Portal.env.get()` or `document.documentElement.dataset.env`.
- Live-mode warnings: Create payment shows "You are in Live mode. This creates a real payment request." The API explorer on Docs only sends in Test mode.
- With the backend, every request sends `Portal-Environment: test|live`, and switching environment reloads lazy sections (`Portal.lazy.reload`) or the page. Never cache data across environments.

### 8.10 Theme

- Users choose the theme in **Settings → Appearance**: Light, Dark or System. System is the default and follows the OS live. The choice applies straight away and is not part of the save bar. There is no theme switch in the sidebar or the context menu.
- `theme.js` runs in `<head>` without `defer`, reads `portal:theme` (`light`, `dark` or `system`), resolves it, and sets `data-theme` before first paint. It also sets `data-sidebar` the same way.
- `Portal.theme.setPreference(pref)` saves the preference; `Portal.theme.preference()` reads it. During a change, `is-theming` on `<html>` cross-fades colours for 260 ms.
- `Portal.theme.set(theme, { persist: false })` changes the theme without saving it. The design system site uses this for its preview tabs. `[data-theme-toggle]` elements (the review hub's switch) call `Portal.theme.toggle()`.

```flow
title: Theme resolution
(theme.js runs in the head) -> Read portal:theme from localStorage
[Stored preference?]
  |light or dark| Use it as is
  |system or nothing| Follow prefers-color-scheme and listen for OS changes
Set data-theme on html before first paint
|Settings → Appearance| Portal.theme.setPreference(pref) saves it -> @Stored preference?
```

### 8.11 Notifications

`pages/js/notifications.js` loads on every dashboard page, right after `layout.js`.

- The bell (`.bell`) sits before the Test mode switch. While anything is unread it rings every few seconds and shows a count (up to "9+"); it rings once more on hover. Its `aria-label` says "Notifications, 5 unread".
- On desktop it opens `.notif-panel` in the top layer under the bell, with the latest six items, Mark all as read and View all notifications. At ≤600px it opens a bottom sheet instead.
- `pages/notifications.html` (`notifications-page.js`) lists everything grouped by Today, Yesterday and Earlier, with All, Unread and group filters, and a ⋯ menu per row (Mark as read or unread, Delete).
- `Portal.notifications` is the single source of truth: `all()`, `unreadCount()`, `setRead(id, read)`, `markAll()`, `onChange(fn)`. Clicking a notification marks it read.
- Read state is a UI preference in `localStorage` (`portal:notifications-read`) until the API exists. Deleting is in-memory only. Replace `NOTIFICATIONS` with `GET /notifications` (see `docs/API.md` section 8.19).

### 8.12 One-time passcodes

Settings → Security has a One-time passcodes card (`pages/js/settings-otp.js`, styles in `components/otp.css`). Each flow opens as a pop-up.

- **Authenticator app.** Generates a 20-byte secret with `crypto.getRandomValues`, shows the base32 setup key and the `otpauth://` link (both copyable), previews the live code with a 30-second countdown bar (prototype only), and verifies a typed code with TOTP (RFC 6238, HMAC-SHA1 through WebCrypto, 6 digits) allowing ±1 time step. On success the badge reads "Authenticator on" and backup codes open next.
- **Backup codes.** Ten single-use codes (`xxxx-xxxx`), shown once, with Download .txt and Copy all. Generating again asks for a danger confirm.
- **Support verification code.** Six digits, valid for 5 minutes, with a countdown, Copy and Generate new code. When time runs out the code is struck through.
- In production the server generates and stores the secret and codes (`docs/API.md` section 8.20). The prototype keeps them in page memory only and never stores them.

### 8.13 Documentation pages and flow diagrams

The three team documents are also pages in Portal, in the same layout as every dashboard page: Docs in the sidebar opens a group with API guide (`docs.html`), Product, Frontend and Backend.

| Markdown | Page |
| --- | --- |
| `docs/DESIGN-PROCESS.md` | `pages/doc-product.html` |
| `docs/FRONTEND.md` | `pages/doc-frontend.html` |
| `docs/API.md` | `pages/doc-backend.html` |

```bash
node tools/build-docs.mjs
```

- The script has no dependencies. Run it after editing any of the three files and commit the Markdown and the generated pages together, so they open straight from the file system. Never edit the generated HTML.
- It supports what the docs use: headings (with GitHub-style ids, so `#8-patterns` links keep working), paragraphs, bold, italic, inline code, links (links between the three `.md` files become links between the pages), ordered, unordered and nested lists, tables, blockquotes, horizontal rules, fenced code with a copy button, and `flow` blocks. All text is HTML-escaped; there is no inline script or style.
- The "Contents" list is dropped from the page: the sticky table of contents (with scrollspy, a select on small screens, `pages/js/doc-reader.js`) replaces it. Styles live in `components/prose.css` and `components/flow.css`; the reader layout is `pages/css/doc-reader.css`, shared with `docs.html`.
- Re-running gives the same output except the "Last updated" time. Set `SOURCE_DATE_EPOCH` to pin it.

```flow
title: Documentation build
(Edit docs/*.md) -> node tools/build-docs.mjs -> {Markdown to HTML; flow blocks to diagrams; heading ids and the table of contents} -> pages/doc-*.html -> (Commit the Markdown and the pages)
```

**Flow syntax.** A fenced block with the language `flow`. It stays readable as plain text on GitHub, and is drawn as boxes and arrows (a vertical stack on phones) on the pages.

| Write | Means |
| --- | --- |
| `title: Text` | Caption and accessible name of the diagram (first line) |
| `Step text` | A step. Each line follows the previous one with an arrow |
| `A -> B -> C` | Several steps on one line (spaces around `->` are required) |
| `(Text)` | Start or end (accent colour) |
| `[Question?]` | A decision. Its branches follow on the next lines, indented |
| `  \|label\| Step -> Step` | A branch of the decision above. A label in pipes names the edge into the step after it, on any line or step |
| `@Step text` | Go back (or ahead) to a step with exactly that text: retries and loops |
| `{One; Two; Three}` | Several items side by side in one box, with no order between them |
| `// note` | A comment, not drawn |

- A decision inside a branch takes its own branches, indented one level deeper.
- After the branches, an unindented line continues the main path.
- Keep each box to a few words, and each flow under about 15 boxes. Split a longer process into two flows.

```text
title: Webhook failure and retry
(Event happens) -> Delivery sent to the endpoint
[2xx within 10 seconds?]
  |yes| (Delivered)
  |no| Retrying with backoff -> [5 attempts used?]
    |no| @Delivery sent to the endpoint
    |yes| Dead-lettered
```

### 8.14 Overview cardholder cards

The panel beside "Volume over time" on Overview (`pages/js/overview-cards.js`, styles at the end of `pages/css/overview.css`). It is a lazy section named `holders`; Overview loads `js/data/cards.js` before `overview-data.js` for its sample data.

**Layout.** `.ov-row` puts the chart and the panel side by side (`minmax(0, 1fr) 372px`); at 1100px and below they stack. On desktop the chart is 318px tall so both cards end on the same line. The header matches the chart card: `card__title` on the left, a `t-meta` link "All cardholders →" on the right, same baseline.

**The card.** ID-1 proportions (85.6 × 53.98), 12px radius, `--color-neutral-900` face with a `--color-neutral-780` border in both themes (a card is dark, like the real one). The wordmark, chip, masked number, name, "Physical · USD · Axys" and the network mark.

| Control | Where | What it does |
| --- | --- | --- |
| Search | Top of the panel | Combobox (`role="combobox"`, `aria-activedescendant`). Matches name, email or last 4 digits; up to 5 results with the match underlined and a status badge. ↑ ↓ move, Enter selects, Esc closes, then clears. `/` focuses it from anywhere on the page. "No cardholder matches …" when empty |
| ‹ › and ← → | Beside the name | Previous and next cardholder, wrapping, with "n of N". The arrow keys work while focus is anywhere in the panel except the search field |
| Copy | Card, top right | Copies the full number with `Portal.copyText`; the icon turns into a green check with "Number copied" for 1.6 s |
| Freeze / Unfreeze | Card, top right | Freeze asks with `Portal.confirm` (same copy as Cardholders), then dims the card with "Frozen"; the button reads "Unfreeze" |
| Eye | Number row, under Freeze | Shows the full number (`aria-pressed`); hides itself after 30 s, on switch and on flip. Disabled while frozen |
| Click the card (Enter or Space) | Card | Flips to the back: number, expiry and CVV, each with a copy button. "Hides in 0:30" counts down, then it flips back |

The icon buttons on the card are borderless (no border, no fill), `--color-neutral-400` at rest and white on hover or when on, 32px hit area. Tooltips (`.pc__tip`) show on hover and keyboard focus; the right-most ones align to the right edge so they stay inside the card.

**Rules.**
- Values are shown only after an action and hidden again after 30 s. They are never written to storage, the URL or a log. With the API they come from `POST /cards/{cardId}/details` per action (`docs/API.md` 8.6). The prototype's `details()` helper makes fake values from the card ID.
- Buttons inside the card do not flip it. The card's click handler ignores clicks from buttons and from icons a button has just swapped out.
- The front is `inert` while the back shows, and the back while the front shows, so Tab never reaches hidden controls.
- Cardholder changes are announced in a polite live region ("Ethan Wright, card ending 8943, 15 of 21").
- `prefers-reduced-motion` turns the flip into an instant swap.

### 8.15 Round 12 additions

Round 12 added what the December 2026 screenshots of the live portal show (`Last version design/2026-12-update/`). Everything is built with the existing components; the new page styles use tokens only.

**Checkout design** (`checkout-design.html`, `js/checkout-design.js`, `css/checkout-design.css`, data `js/data/checkout.js`).
- First card: the platform flags (`features`) as read-only badges and an on-ramp sessions `dataTable` in the lazy section `onramp`.
- `.cd-layout` is a two-column grid (form, then a sticky preview); it stacks at 1100px.
- The form: theme tiles `.cd-theme` (buttons with `aria-pressed`), corners as `.radio-cards`, brand (display name ≤ 60, `<input type="color">` + hex field + `.cd-swatch` buttons, logo none / upload / link), card payment page radio cards, support and terms links.
- The preview `.ckp` is repainted by `paint()` on every input: colours and radius go through `style.setProperty` on custom properties (CSP allows it), never inline `style` attributes.
- Uploads are read with `FileReader` as a data URL (PNG, JPEG, WebP, ≤ 24 KB) and shown with an `<img>`; the CSP allows `data:` images. A linked https logo cannot load under `img-src 'self' data:`, so the preview shows the initial and a note.
- `Portal.trackDirty(form, saveBar, { onSave })` drives the save bar (Reset, Save design). `onSave` validates the hex colour and https links with `Portal.fieldError` and returns false to keep the bar.

**Payment links** (`payment-links.html`, `js/payment-links.js`, `css/payment-links.css`, data `js/data/payment-links.js`).
- New link form: the currency select rebuilds the "Way of paying" options from `paymentLinkWays`; "The customer types it" disables the amount field.
- Make link validates, prepends the link, and opens a `Portal.confirm` ("Your link is ready") whose confirm button copies the URL.
- The list is a grid of `.pl-row` (columns `minmax(0,1fr) 170px 120px 380px`; two rows at 1240px; one column at 860px) filtered by a segmented control (Active, Switched off, All).
- Payments expands a `dataTable` of the link's checkouts; each Transaction link goes to `transactions.html?q=<requestId>&range=0&open=<requestId>`.
- Switch off uses a danger `Portal.confirm`; Switch on does not ask.

**Transactions drawer.** `completedAt(p)` adds a Completed or Closed row. `linkSection(p)` adds "Payment link & customer" when `Portal.data.paymentLinkFor(p.id)` finds a link (customer, email, opened, amount, try, a `.drawer__rule`, link title and status, created, amount on the link, way of paying, usage, URL with copy, Open payment links). `?open=<requestId>` opens the drawer after the first render.

**Overview promo.** `.ov-promo` "Make the checkout yours" with Customize design. The dismiss button stores `portal.promo.checkout=hidden` in `localStorage` inside try/catch; with no storage it just hides for the visit.

**Webhooks.**
- `Portal.data.webhookEvents` is keyed by object: `{ payment: { area, types: [...] }, card: { ..., sensitive: ['card.otp_code'] }, ... }`. `Portal.data.expandWebhookEvents(list)` expands `*` and `object.*` for display.
- The endpoint form: URL (≤ 500), description (≤ 100, blank clears), Enabled / Disabled radio, presets (All events, Payments only, Cards only, Clear), an "Everything `*`" checkbox, and per-object groups with an `object.*` box. `syncEvents()` disables and ticks the boxes a wildcard covers; `readEvents()` stores the smallest list (`*`, then `object.*`, then single types). `card.otp_code` has an OTP badge.
- Event chips show `*` as "All events".
- Delivery queue: lazy section `queue`, a `dataTable` over every endpoint's deliveries with a status filter, an endpoint ID search, Refresh queue, attempts "n / 5", next try or delivered time, last HTTP code (`.wh-code--ok`/`--bad`) and Retry delivery on dead letters. `refresh()` re-renders it.

**API keys.**
- Scopes include Widget; the label allows 100 characters.
- `offeringPicker(selected, prefix)` returns `{ node, read, validate }`: an Unlimited checkbox, then one group per provider with "(all offerings)" (`PROVIDER.*`) and each offering. Ticking a provider disables its offerings. `read()` returns `[]` for Unlimited.
- The create drawer and the row menu's "Edit allowed offerings" dialog (`dialog--wide`) both use it. The table's Allowed offerings column shows an Unlimited chip or the first entry plus "+n".

**Docs.** Guide chips (`.docs__guides`), the ForumPay guide sections and the samples in `SAMPLES` (quote, optionA, optionAnext, optionB, optionBnext, read, payout, widget). "Copy as Markdown" (`[data-copy-markdown]`) walks the guide with `toMarkdown()` (headings, paragraphs, lists, tables, code) and copies it with `Portal.copyText`.

**Design system changes.**
- `dialog.css`: an open dialog is a flex column; head and foot do not shrink; the body scrolls (`flex: 1 1 auto; min-height: 0`). Tall dialogs no longer hide their footer.
- `drawer.css`: `.drawer__rule`, a divider between groups in a drawer section.
- `descriptions.css`: `.note--warning`, the warning colour variant of `.note`.

### 8.16 Portal v2 changes

Round 12 is frozen in `archive/v1-round12/`. v2 changes:

- **Badges** (`badge.css`): same tinted fill and colours as before; the `::before` dot and its pulse are removed, so a badge is text only. Chips are unchanged.
- **Amount hero** (`descriptions.css`): `.amount-hero > .badge { margin-left: auto }` puts the status at the right edge in every drawer that has one.
- **Confirm pop-up** (`drawer.css`): `.confirm__details` is a single `minmax(0, 1fr)` column and `dd` wraps (`overflow-wrap: anywhere`).
- **Chip lists**: `Portal.chipList()` (5.2) with `.chips--line`, `.chip--more` and `.chip-pop`. Chips in a line are capped at 200px with an ellipsis.
- **Payment links**: `readyDialog(link)` replaces the confirm. Rows `.pl-ready__row` (label, value, `copy__btn`), footer Copy all and Done.
- **Checkout** (`checkout-design.*`): the label is "Checkout". The form is one card of `.cd-step` rows (180px label column, controls). Theme tiles `.cd-theme__swatch` with `.cd-theme__mini` and `.cd-theme__check`; corners `.cd-corner` (name and description on top, `.cd-corner__demo--{rounded,soft,sharp}` at the bottom of the box); card pages are one column. The preview is `.cd-stage` → `.cd-browser` → `.ckp`, then `.cd-applied` chips; the badge shows "Not saved yet" in warning colour while dirty. The developer snippet is `<details class="cd-dev">`.
- **Issuers**: `.issuer__lead` truncates the program, `.issuer__stats` has a bottom divider, chips use `chipList` (3 currencies, 1 event).
- **API keys**: `offeringPicker()` now returns the v2 picker: `.radio-cards` for Unlimited / Only the ones I choose, a search field, `.og` sections with an `.og__all` switch, a count, `.check.og__item` rows and `.og-summary`. Turning a provider's switch on ticks its offerings and remembers what was ticked before. `editOfferings()` opens `Portal.drawer`.
- **Webhooks**: the Events column is `chipList(events, { max: 1 })`; `*` is one chip "All events *".

## 9. Responsive rules

| Breakpoint | Changes |
| --- | --- |
| > 1100px | Full layout: sidebar 256px (collapsible to 60px icons, state saved), KPI strips in a row, two-column grids |
| ≤ 1100px | KPI strips wrap to two columns (three-cell strips stack); two-column grids stack |
| 861–1100px | Page padding 32px |
| ≤ 860px | Sidebar becomes an off-canvas drawer opened by the hamburger in the app bar, with a scrim; Esc closes it. Tables keep their columns and scroll sideways inside their card. The current menu item uses the text colour, not orange |
| 601–860px (tablet) | 24px page gutters; the search trigger keeps its label (truncated, no ⌘K hint) |
| ≤ 600px (phone) | Tab bar at the bottom (`.tabbar`: Overview, Payments, Cards, Developers, More); drawers, pop-ups and dialogs become bottom sheets; action menus dock to the bottom while dropdown lists stay under their field; fields use 16px text; icon buttons in headers, card heads, toolbars and the app bar go square and icon-only; the Test switch reads "Test"; the bell opens a sheet; form grids go to one column; toasts go full width above the tab bar; toolbar segmented controls scroll sideways |

The tab bar's active item comes from the page id (`sectionOf()` in `layout.js`); pages outside the four sections highlight More, which opens the sidebar drawer (`Portal.setNavOpen(true)`). The active item uses the text colour on a neutral `bg-selected` pill. Pages get extra bottom padding so content clears the bar.

Rules:

- **No horizontal page scroll** at 390px. `tools/check-overflow.js` checks every dashboard page. Only tables (`.table-wrap`), code blocks, segmented controls and tabs may scroll sideways inside themselves.
- Long text **wraps** (descriptions, notes) or is **truncated with an ellipsis** and a full value in `title` or a copy button (IDs, URLs, addresses). Use `min-width: 0` on flex and grid children so ellipsis works.
- Aim for touch targets of at least 40px on phones (WCAG 2.2 asks for 24px minimum; check icon buttons especially).
- Test at 390px (iPhone 13), 860px, 1100px and 1440px.

## 10. Accessibility checklist

- [ ] One `h1` per page; headings in order.
- [ ] Every control has a visible label or an `aria-label` (icon buttons always do).
- [ ] Focus is visible (accent ring from `focus.ring-*` tokens) and never removed.
- [ ] Tab reaches every control; Esc closes drawers, dialogs, menus, popovers and the mobile sidebar.
- [ ] Dialogs and drawers use native `<dialog>` with `showModal()`, so focus is trapped and returns to the opener.
- [ ] Destructive confirms start focus on Cancel.
- [ ] Status is never colour alone: badges have text, deltas have an arrow and a sign, chart series have labels and values.
- [ ] Segmented controls and tabs use `radiogroup`/`radio` and `tablist`/`tab` with arrow-key support.
- [ ] Switches use `role="switch"` with `aria-checked`.
- [ ] Custom selects use `listbox`/`option` with keyboard support, and keep the native `<select>` as the value.
- [ ] Table rows that open drawers are focusable with an `aria-label` ("Open payment req_…"). Sortable headers set `aria-sort`; filter buttons are named "Filter Status".
- [ ] Charts are keyboard-scrubbable (arrows, Home, End) and the readout shows the value in text.
- [ ] Loading sections set `aria-busy`; errors use `role="alert"`; toasts use a polite live region.
- [ ] Form errors are linked with `aria-describedby` and set `aria-invalid`.
- [ ] Contrast meets WCAG 2.1 AA in both themes. Known exception: page-header actions use white on orange-600 (about 3.3:1) at the design's request, with bold labels. Graphite primary buttons pass.
- [ ] `prefers-reduced-motion` turns off count-ups, chart drawing, slides and skeleton shimmer.
- [ ] The collapsed sidebar shows tooltips on hover and on focus.
- [ ] Icon-only buttons on phones keep their label for screen readers; the "+" is named "New payment" and the bell "Notifications, n unread".
- [ ] The leave guard and confirms are `alertdialog`s with a labelled title.
- [ ] Flags have an accessible country name, or are hidden when the text already names the country.

## 11. Security rules

1. **Content-Security-Policy** on every page (meta tag now, HTTP header in production):
   `default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'`.
   No inline `<script>`, no inline `<style>`, no `style=""` attributes in HTML. Setting `el.style.setProperty()` from JS is allowed (CSSOM is not blocked by `style-src`).
2. **No `innerHTML`**, `outerHTML`, `insertAdjacentHTML` or `document.write`. Build DOM with `Portal.el` and `textContent`. Icons are built with `createElementNS`.
3. **No third-party URLs**: no CDN scripts, fonts or analytics. Everything is self-hosted.
4. **Secrets**:
   - API key secrets are shown once in a reveal dialog after creation or rotation. The dialog makes the user confirm they stored it before closing.
   - Webhook signing secrets are masked (`whsec_••••7Qx2`) and revealed for 10 seconds on request.
   - Secrets are never written to `localStorage`, URLs, logs, toasts or the console.
   - Key IDs in tables and logs are masked (`pk_live_…94f2a`).
5. **Storage**: `localStorage` holds UI preferences only: `portal:theme` (`light`, `dark` or `system`), `portal:sidebar`, `portal:env` and `portal:notifications-read` (a list of notification IDs). Never tokens, secrets or data.
   - OTP secrets, backup codes and support codes are generated with `crypto.getRandomValues` and live only in page memory in the prototype. In production they come from the server and are never stored in the browser.
6. **URL parameters** used for deep links are length-limited (80 characters) and matched against known values or IDs before use. They are never inserted as HTML.
7. **CSV**: use `Portal.downloadCsv`, which neutralises formula injection.
8. **Links** that open new tabs use `noopener`.
9. **Production server** must add `frame-ancestors 'none'`, HSTS, `X-Content-Type-Options: nosniff` and the CSP as headers.
10. **Authorization** happens on the server. Hiding a button for a role is a convenience only.

## 12. Performance

- No framework and no dependencies. Each page loads one CSS file (plus optional page CSS) and about ten small scripts.
- Fonts are self-hosted variable WOFF2 files (Inter, JetBrains Mono, Archivo), Latin subset, with `font-display: swap`.
- Icons are inline SVG paths built in JS, so there are no icon requests.
- Lazy sections fetch only near the viewport; skeletons reserve space so there is no layout shift.
- Animations use `transform` and `opacity`. Count-ups and chart drawing run once on load.
- Avatars are small SVGs (about 10 KB each).
- With the backend: paginate on the server (25 per page), debounce search inputs (150 ms), cancel stale requests with `AbortController`, and pause the Event logs live tail when the tab is hidden.

## 13. Testing

Playwright and Chromium are needed (`npm i -D playwright`, then `npx playwright install chromium`).

```bash
# Screenshot, console and CSP errors, in light, dark and at phone width
node tools/check-page.js "$PWD/pages/transactions.html" /tmp/tx shot dark shot
node tools/check-page.js "$PWD/pages/transactions.html" /tmp/tx-m mobile shot click:"[data-create-payment]" shot

# Design system pages by hash, and a click-through on Settings
node tools/check-page.js "$PWD/design-system/preview/index.html#button" /tmp/ds shot dark shot
node tools/check-page.js "$PWD/pages/settings.html" /tmp/st 'click:#tab-security'

# Horizontal overflow at 390px on every page
node tools/check-overflow.js

# Rebuild tokens after editing JSON
node design-system/scripts/build-tokens.mjs

# Rebuild the documentation pages after editing docs/*.md
node tools/build-docs.mjs
```

Actions for `check-page.js`: `dark`, `mobile` (anywhere in the list; it sets the viewport before loading), `full`, `shot`, `wait:<ms>`, `click:<selector>`, `type:<selector>=<text>`. See `docs/TESTING.md`.

Before pushing:

1. No console errors or CSP violations.
2. Light and dark both look right.
3. No horizontal scroll at 390px; the sidebar is a drawer.
4. Keyboard: Tab reaches everything, Esc closes overlays.
5. Tokens rebuilt if any JSON changed.

Suggested next step: add Playwright tests for the main flows (create payment, refund, approve payout, create key) and an axe accessibility scan per page.

## 14. Connecting the real API

### 14.1 Replace `Portal.request`

`Portal.request(value, { delay, fail })` in `design-system/js/dom.js` resolves with sample data after a delay. Replace it with an API client that keeps the same promise-based use:

```js
const API = 'https://pay-api.the-block.com';
let csrfToken = null;

Portal.api = async function api(path, { method = 'GET', body, query, idempotencyKey, signal } = {}) {
  const url = new URL(path, API);
  if (query) Object.entries(query).forEach(([k, v]) => { if (v !== '' && v !== null && v !== undefined) url.searchParams.set(k, v); });
  const headers = { Accept: 'application/json', 'Portal-Environment': Portal.env.get() };
  if (body) headers['Content-Type'] = 'application/json';
  if (method !== 'GET') {
    headers['X-CSRF-Token'] = csrfToken;
    headers['Idempotency-Key'] = idempotencyKey || crypto.randomUUID();
  }
  const response = await fetch(url, { method, headers, body: body && JSON.stringify(body), credentials: 'include', signal });
  if (response.status === 401) { window.location.href = 'login.html'; return new Promise(() => {}); }
  const data = response.status === 204 ? null : await response.json();
  if (!response.ok) throw Object.assign(new Error(data?.error?.message || 'Request failed'), data?.error);
  return data;
};
```

- Load `GET /me` first to get `csrfToken`, the user and permissions.
- On `403 REAUTH_REQUIRED`, open a 2FA dialog, call `POST /auth/reauth`, and retry.
- Map errors with a `field` to `Portal.fieldError`; others to an inline note in the drawer.
- Keep money as strings end to end.

### 14.2 Replace the data files

Each `pages/js/data/*.js` file becomes calls in the page script's lazy `fetch`:

```js
// Before
Portal.lazy.register('transactions', { fetch: () => Portal.request(payments), render });
// After
Portal.lazy.register('transactions', { fetch: () => Portal.api('/payments', { query: currentQuery() }), render: (list) => { table.setRows(list.data.map(fromApi)); setCounts(list.counts); } });
```

- Write a small `fromApi` mapper per object, using the field mapping table in `docs/API.md` section 16, so page code changes as little as possible.
- Move filtering, sorting and pagination to the server: toolbar filters and column filters become query parameters (`docs/API.md` section 4), and `dataTable` should get a server mode (`onQueryChange` plus `setPage({ rows, hasMore, totalCount })`). Until then, client-side filtering works for small lists.
- After a create, update or delete, call `Portal.lazy.reload(name)` or update the row from the response.
- Remove the data `<script>` tags from each page when its file is no longer used.

### 14.3 Update the CSP

Allow the API host in `connect-src` on every page (meta tag and server header):

```
connect-src https://pay-api.the-block.com
```

If the issuers' secure card display is used for the Overview cardholder panel (`docs/API.md` 8.6), allow only that issuer origin in `frame-src` (hosted frame) or `connect-src` (direct call), and only on `overview.html`.

If avatars or statement PDFs are served from another host, add it to `img-src` or use signed same-origin URLs. If the live tail uses Server-Sent Events, it uses `connect-src` too. Keep `form-action 'none'` unless the sign-in form posts directly.

### 14.4 Other wiring

- Sign-in (`login.html`) posts with `fetch`, handles 2FA and OAuth redirects, then goes to `overview.html`.
- Sign out calls `POST /auth/sign-out`.
- The sidebar user and role-based visibility come from `GET /me`; the usage meter from `GET /me/usage`; the bell from `GET /notifications/unread-count`; the theme can sync with `GET /me/preferences`.
- Hide or disable actions the user's permissions do not allow, with a tooltip saying why ("Another admin must approve this payout").

## 15. Coding conventions

- **JS**: one IIFE per file with `'use strict'`. `const` by default. Two-space indent, single quotes, semicolons, trailing commas in multi-line literals. Short helpers at the top, page sections separated by comment rules.
- **No globals** except `window.Portal`. Page-only helpers stay inside the IIFE.
- **Data attributes for hooks** (`data-filter`, `data-table`, `data-export`), classes for styling. Do not select by styling classes in JS.
- **CSS**: BEM-like names (`block__element--modifier`), one file per component, tokens only, no `!important`, no IDs. Logical order: layout, box, type, colour, motion.
- **Copy**: sentence case, plain English, no exclamation marks, numbers with units and currency, "Cancel payment" not "Cancel" on destructive buttons. Uppercase only for codes (`PAID`, `FIAT_CARD`).
- **Money**: strings at the boundary, `fmt.money` for display, currency beside every amount, right-aligned in tables.
- **Dates**: UTC everywhere, shown with `fmt.*`, with `UTC` in titles where exact times matter.
- **Deterministic sample data**: seeded random, fixed "now" (27 Nov 2026, 12:00 UTC).
- **Comments** explain why, not what. Each file starts with a short header saying what it does.
- **Do not change** `pages/login.html`, and do not redesign `pages/overview.html` without design review.

## 16. Known limitations

- All data is sample data; actions change in-memory objects and are lost on reload.
- Filtering, sorting and pagination run in the browser; they must move to the server for real volumes.
- `Portal.request` always succeeds unless told to fail; error states are only partly exercised.
- No real auth: the sign-in page redirects to Overview for the demo; there is no session, 2FA check, role or permission enforcement. All pages behave as an Admin.
- No routing: each page is a separate HTML file and reloads the shell. Deep links use query strings.
- The ⌘K palette only searches records loaded on the current page.
- Environment state is per browser (`localStorage`) and does not change the data shown.
- The Overview cardholder panel uses fake card numbers made from the card ID; the eye, Copy and the card back need `POST /cards/{cardId}/details` and the `cards:reveal` permission before production. The phone layout of the panel is not designed yet (it stacks under the chart).
- Overview metrics are fixed per range; metric definitions are not confirmed (see `docs/API.md`).
- PDF statements, the audit log and alert delivery are not built. Notifications are sample data; their read state is per browser and deletes are lost on reload.
- OTP is a front-end demo: secrets and codes are made in the page and nothing is enforced at sign-in.
- Only Settings tracks unsaved changes; other forms live in drawers and are discarded on close.
- Charts are hand-written SVG for this dashboard's needs; a charting library may be wanted for more chart types.
- The custom select enhances `select.select` by patching `HTMLSelectElement.prototype.value` so page code keeps working; a framework port should use a proper listbox component instead.
- The sign-in page (`login.html`) is the original v0.14 design. It does not use the design system and keeps its own inline script and styles, so it does not follow the CSP rules above; it needs its own pass before production.
- No automated tests beyond the screenshot and overflow scripts.
- Payment links, checkout design and the delivery queue are in-memory: a saved design, a new link or a retried delivery is lost on reload. Linked https logos are not previewed (CSP).
- Only tested in recent Chromium; Safari and Firefox need a pass (especially `<dialog>`, backdrop blur and clipboard).

## 17. Changelog

| Round | Summary |
| --- | --- |
| 1 | Build-out: lazy sections with skeletons, all sidebar pages, The Orange Card wordmark. |
| 2 | App bar with breadcrumbs, ⌘K and Test mode; bottom sheets; first tactile buttons; flags, card marks, placeholders; support pop-up. |
| 3 | Header sidebar toggle, custom selects, avatars, column filters, smooth charts, design system site, right-click menu, team docs. |
| 4 | 4px lip, 12px radius, bold labels; page-header layout; icon-only buttons on phones; contextual context menu; scrollbars; usage levels; theme preference. |
| 5 | Orange only in page-header actions; graphite primary; "+" New payment in the app bar; sidebar state before first paint; theme only in Settings. |
| 6 | `animateSwap`; sort arrows on number and date columns; Create payment as a pop-up (`modal: true`). |
| 7 | Copy fixes and `copyText` fallback; top-layer dropdowns and menus (`showOnTop`); option icons (`optionIcon`); currency logos. |
| 8 | Mobile and tablet: scrolling tables, 16px fields, hamburger, "Test" label, tab bar, notifications bell and page. |
| 9 | Dropdowns under their field on phones; tab indicator fix; no orange in phone menus; bell hover; leave guard; OTP. |
| 10 | Page skeleton until the shell mounts (no squeezed-text flash); Digital Assets Center one-line text wordmark with "Niwan · Partner ID #126751" in the sidebar; active phone tab without a background pill; smaller wordmark on phones. |
| 10.1 | Overview cardholder cards panel beside the volume chart (`overview-cards.js`): search with ↑ ↓ Enter Esc and `/`, ← → between cardholders, Copy and Freeze on the card, the eye under Freeze, flip for number, expiry and CVV; `overview-data.js` merges into `Portal.data`. |
| 12 | Round 11 frozen in `archive/v1-round11/`. Gap fill from the December 2026 live portal: Checkout design and Payment links pages, Payment link & customer and completed time on the receipt (`?open=`), Overview checkout promo, webhook status, presets, `*` / `object.*` wildcards and the delivery queue, Widget scope and the offering picker with Edit allowed offerings, the ForumPay guide with Copy as Markdown. DS: dialog flex column, `.drawer__rule`, `.note--warning`. |
| v2 | Round 12 frozen in `archive/v1-round12/`. Badges without the dot (fill unchanged), status at the right of the amount, `Portal.chipList` with "+n" pop-ups (issuers, webhooks, keys), the link-ready pop-up with copy per row, Copy all and Done, "Checkout" label and the redesigned Checkout page, allowed offerings in a side panel with search and provider switches, confirm details wrap. |
| v2.1 | Round 13. Issuer card art (Axys, Hypercard, Interlace) with tooltips via `issuerMark` and `Portal.tip`; searchable selects with flags (`Portal.countryOptions`, `data-img`, `data-hint`, `data-search`, search from 8 options); selects now work inside drawers and dialogs (`showOnTop` appends to the open modal); Add cardholder grouped as Basic identity, Identity provenance, Residential address; cardholder drawer shows enrolments, identity provenance, address and card orders; Card orders rebuilt on the orders API (5 KPIs, state tabs, pay step with address and countdown, numbered New card order steps with live quote); new Balance page (prepaid TRC-20 and BSC wallets, statement); drawer `setSubtitle`; partner line removed from the sidebar.; sidebar order from the team preview (Payment Links and Checkout after Transactions, Partner Balance as its own item with BSC and TRON marks), API requests meter removed, Log out asks first |
| v2.2 | Round 14, from the API handoff and the real-portal screenshots (`final-screenshots/`). Payments: real statuses, gateways and `next[]`; refunds only where the offering has a REFUND route, with credit note; payouts as withdrawals; payment links with customer-set min/max; Checkout feature flags. Transactions columns are Order ref, Gateway and Method. Developers: optional key label ("Unlabeled key"), allowed offerings as bare gateways, "I have copied this key"; webhooks Enabled/Disabled, `*` and `group.*` events, presets, no secret reveal, delivery queue with status/UUID filters and "n / 5" attempts; Docs page with the real headers, retries, scopes and error table. Cards: order states, Paid via, pay step with checks, Reference block, typed CANCEL; card detail with 60 s reveal, freeze reasons, Change PIN, balances, top-ups and transactions; enrolment actions; Interlace MoR/Gateway. Overview route and currency shares as donuts; "View receipt" on each transaction (drawer + plain-text download); new Payment Sandbox page (`sandbox.html`, session in Test mode, no pasted key) showing the `POST /payments` body and a sample answer. |
| v2.3 | From the real portal's card program screens: Card program section in the sidebar with one page per issuer (`card-program.html?issuer=`: KPIs, the issuer's card orders, direct record lookup, cardholders and ledger tables, Interlace flavour); issuer shown as its card picture with the name in the tooltip, dropdowns show the name only; Cardholders table has Email instead of Country and no Cards column; new design-system date picker and file upload (native date and file inputs are upgraded automatically; `data-native` opts out); `cardholders.html?cardholder=&card=` opens a card, `?new=1` opens Add cardholder; `tools/build-bundle.mjs` makes one offline HTML file of the whole prototype. |
