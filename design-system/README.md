# Portal design system

Version 1.0 (review). Built from the Figma moodboard (file `Portal-Dashboard`, page *moodboard*), adapted to the Portal brand. The orange accent is kept; the neutrals, sizes, radii and component patterns follow the references.

The sign-in prototype (`pages/login.html`) deliberately keeps its own original design and is not built from this system.

## Preview

Open `index.html` at the repo root in a browser. No build step or server is needed. It links to:

| Page | File |
| --- | --- |
| Overview dashboard (and the 15 other dashboard pages) | `pages/overview.html` |
| Sign in (original v0.14) | `pages/login.html` |
| Design system site: foundations, every component with its states, patterns, live token panel | `design-system/preview/index.html` |

The site routes by hash, so a page can be linked directly: `#button`, `#table`, `#select`, `#drawer`, `#otp`, `#progress`, `#context-menu`, `#leave-guard`, `#responsive`. Its Light and Dark tabs preview a theme without saving it.

## Folder structure

```
design-system/
  tokens/                 ← source of truth (edit these)
    primitives.json         tier 1: raw values (colour scales incl. graphite, type sizes, spacing, radii, motion)
    semantic.json           tier 2: meaning, per theme (light / dark)
    components.json         tier 3: per-component tokens (button, input, nav, card, table, progress, drawer, scrollbar…)
  scripts/build-tokens.mjs  JSON → css/tokens.css
  css/
    tokens.css              GENERATED, do not edit
    portal.css              single entry point; pages link only this
    foundations/            fonts, base (reset, focus, scrollbars, content swap), type roles
    components/             one file per component: button, input, switch, segmented, badge, avatar, card, table,
                            nav, feedback, dialog, chart, skeleton, logo, form-controls, tabs, toolbar,
                            column-filter, descriptions, settings, menu, drawer, notifications, otp, prose, flow
    layouts/app-shell.css   sidebar, app bar, Test strip, page layout, phone tab bar
  js/                       theme.js, icons.js, dom.js, components.js, patterns.js, lazy.js, shell.js
  fonts/                    self-hosted Inter, JetBrains Mono, Archivo (SIL OFL)
  preview/
    index.html              design system site
    preview-kit.js          page registry and helpers: page(), h.example, h.states, h.tokens, h.tune
    preview-foundations.js  colours, typography, spacing, motion, icons, brand
    preview-components.js   one page per component
    preview-patterns.js     forms, destructive actions, unsaved changes, responsive
    preview.js, preview.css site shell, routing and preview-only styles
pages/                      screens built from the system (html + css + js)
tools/                      check-page.js (screenshots, console errors), check-overflow.js (390px overflow)
archive/v0/                 previous overview prototype and v0.1 tokens, for reference
```

## Components

| Component | CSS | Behaviour |
| --- | --- | --- |
| Button: primary (graphite), header action (orange, inside `.page__actions`), neutral (graphite, Create payment), secondary, ghost, danger. 4px lip, 12px radius, weight 700 | `button.css` | `Portal.btn()` |
| Input, select with option icons (top layer), checkbox, radio cards | `input.css`, `form-controls.css` | `Portal.enhanceSelects()`, `Portal.optionIcon()` |
| Switch, theme switch (review hub), segmented, tabs | `switch.css`, `segmented.css`, `tabs.css` | `[data-switch]`, `[data-segmented]`, `[data-tabs]` |
| Badge (v2: dashed outline in the status colour, text only), chip (dashed outline), one-line chip list with a "+n" pop-up, avatar | `badge.css`, `descriptions.css`, `avatar.css` | `Portal.badge()`, `Portal.chipList()`, `Portal.avatar()` |
| Card, KPI strip, usage meter (green, orange at 75%, red at 90%) | `card.css`, `feedback.css`, `app-shell.css` | `[data-progress]` |
| Table with column filters, sort arrows and pagination; scrolls sideways at ≤860px | `table.css`, `column-filter.css`, `toolbar.css` | `Portal.dataTable()` |
| Copy with check icon and "Copied" bubble | `table.css` | `[data-copy]`, `Portal.copyable()`, `Portal.copyText()` |
| Drawer, pop-up (`drawer--modal`), bottom sheet, dialog, confirm, leave guard. Drawer divider `.drawer__rule`; open dialogs are a flex column so a tall body scrolls and the footer stays visible (round 12) | `drawer.css`, `dialog.css` | `Portal.drawer.open()`, `Portal.confirm()`, `Portal.leaveGuard()` |
| Menu, contextual right-click menu | `menu.css` | `Portal.menu`, `shell.js` |
| Toast, note (`.note`, `.note--warning` added in round 12), banner, empty state, skeleton | `feedback.css`, `skeleton.css` | `Portal.toast()`, `Portal.lazy` |
| App bar, sidebar, tab bar | `app-shell.css`, `nav.css` | `pages/js/layout.js`, `shell.js` |
| Notifications bell, panel, rows | `notifications.css` | `pages/js/notifications.js` |
| One-time passcodes (live code, backup codes, support code) | `otp.css` | `pages/js/settings-otp.js` |
| Settings rows and save bar | `settings.css` | `Portal.trackDirty()` |
| Charts | `chart.css` | `pages/js/overview.js` |
| Wordmark: "Digital Assets Center", text only, one line (DIGITAL ASSETS Black + CENTER Light, Archivo 125% width); partner line `logo-sub`; collapsed mark "D" | `logo.css` | `pages/js/layout.js` |
| Scrollbars | `foundations/base.css` | none |
| Prose (documents rendered from Markdown: headings with anchors, lists, tables, code, blockquotes) | `prose.css` | `tools/build-docs.mjs` |
| Flow diagrams (steps, decisions, branches; rows on desktop, a vertical stack on phones) | `flow.css` | `tools/build-docs.mjs` (```flow blocks) |

## How tokens connect

```
primitives.json      color.graphite.500 = #45454D
semantic.json        action.primary-bg  = {color.graphite.500}   (same in dark)
components.json      button.primary-bg  = {action.primary-bg}
button.css           .btn--primary { --_bg: var(--button-primary-bg) }
components.json      button.header-bg   = {color.orange.600}     (page-header actions only)
```

The build emits every reference as `var()`, not as a copied value. A change at any tier therefore updates everything below it at runtime:

- Change `control.radius` and inputs follow. Buttons use their own `button.radius` (12px).
- Change `accent.solid` and the switch, sort arrows, unread dots, active nav icon (desktop) and theme knob follow. The focus ring uses `accent.ring`.
- Change `button.header-*` and only the orange page-header actions change.

Component CSS never contains raw colours or sizes. The build fails on unknown references, duplicate names, or light and dark modes with different keys.

```bash
node design-system/scripts/build-tokens.mjs
```

Theme: `data-theme="light|dark"` on `<html>`. It is set before first paint by `js/theme.js` from the saved preference (`light`, `dark` or `system`, default `system`, which follows the OS live). Users change it in Settings → Appearance. `js/theme.js` also applies the saved sidebar state (`html[data-sidebar]`) before first paint.

## Lazy loading (dashboard pages)

Every dashboard section is a lazy region. The sign-in page is excluded.

```html
<section class="card" data-lazy="volume" aria-busy="true">
  <div data-skeleton>…skeleton in the content's shape…</div>
  <div data-lazy-content>…real content…</div>
</section>
```

```js
Portal.lazy.register('volume', { fetch: () => api('/volume'), render: (data, el) => draw(data) });
Portal.lazy.reload('volume'); // e.g. after a filter change
```

`js/lazy.js` behaviour:

- A section fetches only when it comes within 120px of the viewport.
- The skeleton shows while the section is busy. Content then fades in, and `render` runs once it is visible, so charts can measure their size.
- A failed fetch shows an inline "Try again" instead of a blank card.

`Portal.request()` in `js/dom.js` simulates the API on every page. Replace it with `fetch()`, and add the API host to the CSP `connect-src`.

## Mobile and tablet

- **Phones (≤600px):**
  - bottom tab bar (`.tabbar`) plus a hamburger menu;
  - drawers, pop-ups and dialogs become bottom sheets (drag the header down to close);
  - dropdown lists open under their field; action menus dock to the bottom;
  - fields use 16px text (no iOS zoom);
  - icon buttons in headers, card heads, toolbars and the app bar are square and icon-only.
- **Tablets (601–860px):** hamburger and drawer navigation; wider gutters.
- **Phones and tablets (≤860px):** tables keep their columns and scroll sideways inside their card. The page never scrolls sideways (`tools/check-overflow.js`).

## Rules

- No shadows. Surfaces separate by 1px borders and background steps; overlays use a blurred backdrop.
- Sentence case everywhere. Labels are never all caps.
- Status is never colour alone. Badges carry text.
- Money uses tabular figures, is right-aligned in tables, and always shows its currency and period.
- Orange is for page-header actions only (one per page). Other primary buttons are graphite.
- Destructive actions use `btn--danger` inside a dialog.
- Tables never stack; they scroll sideways inside their card.
- Content replaced in place uses `Portal.animateSwap()`.
- Payment cards (Overview cardholder panel) use `--color-neutral-900` with a `--color-neutral-780` border in both themes, ID-1 proportions and a 12px radius. Icon buttons on a card are borderless: `--color-neutral-400` at rest, white on hover or when on.
- Page loads never show half-built layout: until `layout.js` mounts the sidebar and app bar, `app-shell.css` reserves their space and shows a page skeleton.
- Motion responds to user actions: buttons sink onto their lip, the segmented indicator slides, the switch knob springs, nav groups expand, the copy button shows a check and a "Copied" bubble, the bell rings, the chart scrubs. On load there is one orchestrated moment, the KPI count-up and chart draw. `prefers-reduced-motion` turns all of it off.

## Front-end security

- Strict Content-Security-Policy on every page:
  - no inline scripts or styles, no third-party hosts;
  - `connect-src 'none'`, `form-action 'none'`, `base-uri 'none'`.
- No `innerHTML`. Dynamic content is built with `createElement` / `textContent`, and icons with `createElementNS`.
- `localStorage` holds UI preferences only (theme, sidebar, environment, read notification IDs). Credentials, tokens, OTP secrets and data are never stored.
- `referrer: no-referrer` and `noindex` on every page.
- **The server must still:**
  - send `frame-ancestors 'none'` (or `X-Frame-Options: DENY`), HSTS and the same CSP as HTTP headers. `frame-ancestors` has no effect in a `<meta>` tag.
  - enforce auth, rate limits and session cookies (`HttpOnly`, `Secure`, `SameSite=Strict`).

## Open items

- Focus and error states were not in the references. They follow the accent ring and the danger colour.
- Gumloop's own dark screens were the reference for the dark palette.
- Data on all pages is sample data (`pages/js/data/*.js`, `pages/js/overview-data.js`, `pages/js/notifications.js`).
- Page-header actions use white on orange-600 (about 3.3:1), below AA for small text. It was requested; labels are bold.

## Testing

```bash
node tools/check-page.js "$PWD/design-system/preview/index.html#button" /tmp/ds shot dark shot
node tools/check-page.js "$PWD/design-system/preview/index.html#table" /tmp/ds-m mobile shot
node tools/check-overflow.js
```

See `docs/TESTING.md`.
