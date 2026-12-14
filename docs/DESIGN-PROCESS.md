# How we designed Portal

For the product design team. This records how the current version of Portal was reached: where we started, the principles we set, the references we used, each feedback round, and the decisions behind them. It ends with open questions and the research we suggest next.

Related: the [frontend guide](FRONTEND.md) explains how the prototype is built, and the [API specification](API.md) lists the backend it needs. Diagrams in `flow` blocks are drawn on the documentation pages in Portal (`pages/doc-product.html`); the syntax is in the [frontend guide](FRONTEND.md#813-documentation-pages-and-flow-diagrams).

## Contents

1. [Summary](#1-summary)
2. [Current state at a glance](#2-current-state-at-a-glance)
3. [Timeline](#3-timeline)
4. [Baseline: the old portal](#4-baseline-the-old-portal)
5. [Principles](#5-principles)
6. [References and the moodboard](#6-references-and-the-moodboard)
7. [The design system](#7-the-design-system)
8. [Feedback rounds](#8-feedback-rounds)
9. [Key decisions and rationale](#9-key-decisions-and-rationale)
10. [Old to new, page by page](#10-old-to-new-page-by-page)
11. [Information architecture](#11-information-architecture)
12. [UX patterns and why](#12-ux-patterns-and-why)
13. [Accessibility decisions](#13-accessibility-decisions)
14. [Responsive decisions](#14-responsive-decisions)
15. [Open questions](#15-open-questions)
16. [Next steps for research](#16-next-steps-for-research)

---

## 1. Summary

Portal is the partner dashboard for The Orange Card's payment orchestration platform: one API in front of Crossmint (card), ForumPay (crypto and payouts) and a blockchain rail (stablecoins), plus a card program with three issuers (Axys, Hypercard, Interlace).

The old portal worked, but it was hard to trust in a payments context: three product names, an ambiguous Live/Sandbox state, all-caps text, orange on everything, and metrics without context. The redesign keeps the brand orange, moves to a calm neutral interface inspired by Gumloop's dashboard, and organises the product by task.

The current prototype has 18 dashboard pages (the 17 sidebar pages plus Notifications) and the original sign-in page, a token-based design system with light and dark themes and a design system site, and documentation for backend (`docs/API.md`) and frontend (`docs/FRONTEND.md`). It went through eleven feedback rounds and a round 12 gap fill from the December 2026 screenshots of the live portal; section 2 describes where they landed. The round 11 version is frozen, untouched, in `archive/v1-round11/`.

## 2. Current state at a glance

| Area | Today |
| --- | --- |
| Colour | Calm neutral interface. Orange appears only on page-header actions (white text), plus small accents: switches, focus rings, sort arrows, unread dots. Every other primary button is graphite with white text |
| Buttons | Tactile: solid fill, 4px darker lip, 12px radius, bold labels; they sink onto the lip on press. Variants: primary (graphite), header action (orange), neutral (graphite, for Create payment), secondary, ghost, danger |
| App bar | Sidebar toggle (panel icon on desktop, hamburger at 860px and below), breadcrumbs, search (⌘K), notifications bell, Test mode switch ("Test" on phones), and an icon-only "+" that opens Create payment as a centred pop-up |
| Sidebar | Navigation, then Invite your team, Settings, Contact support, the API requests meter and the user. No theme switch, no workspace block. Collapses to square icons with tooltips; the state holds between pages |
| Theme | Settings → Appearance: Light, Dark or System (default) |
| Tables | Column filters (text, number, date, options) with chips, sort arrows on number and date columns, pagination. On phones and tablets they keep their columns and scroll sideways inside the card |
| Overlays | Side drawers for details, a centred pop-up for short flows, bottom sheets on phones. Dropdowns, menus and filters open above them |
| Phones | Bottom tab bar (Overview, Payments, Cards, Developers, More); 16px fields so iOS does not zoom; square icon-only buttons in headers; action menus as sheets; dropdowns under their field |
| Safety | Confirms for destructive actions, review steps before money moves, a warning before leaving unsaved settings, one-time passcodes (authenticator, backup codes, support code) |
| Feedback | Toasts, copy check with a "Copied" bubble, usage meter green / orange / red at 75% and 90%, notifications bell and page |

## 3. Timeline

```flow
title: Design process timeline
(Review the old portal) -> Set seven principles -> Tokens v0.1 -> First pass prototype -> Figma moodboard -> Design system v1.0 -> Keep the original sign-in -> Build out every page
|rounds 2 to 12, then v2| Feedback round -> Change the prototype, system and docs
[More feedback?]
  |yes| @Feedback round
  |no| (Current version, Portal v2)
```

| Step | What happened | Output |
| --- | --- | --- |
| 1 | Reviewed the old portal | Screenshots in `Last version design/`, design review in `PROJECT_DESCRIPTION.md` |
| 2 | Set principles | Seven principles (section 5) |
| 3 | Design tokens v0.1 | Orange brand tokens, contrast note (`archive/v0/`) |
| 4 | First pass | Single-file Overview prototype with a sidebar (`archive/v0/prototypes/portal-overview.html`); a Figma "Insprations" frame |
| 5 | Moodboard | About 67 Gumloop screens and Resend login references in Figma, measured |
| 6 | Design system v1.0 | Three-tier tokens, no shadows, orange as accent, self-hosted fonts, strict CSP |
| 7 | Login decision | The original login (v0.14) kept untouched; references used for internal pages only |
| 8 | Build-out | Lazy loading with skeletons; all 15 sidebar pages; The Orange Card wordmark |
| 9 | Feedback round 2 | Header, Test mode switch, bottom sheets, animated buttons, flags, card marks, placeholders |
| 10 | Feedback round 3 | Orange primary with a lip, header sidebar toggle, custom dropdowns, avatars, column filters, smooth charts, design system site, right-click menu, these docs |
| 11 | Feedback round 4 | Tactile buttons (4px lip, 12px radius), page-header layout, contextual menu, scrollbars, usage meter levels, theme preference |
| 12 | Feedback round 5 | Orange only in page-header actions, graphite primary, "+" New payment, stable collapsed sidebar, theme only in Settings |
| 13 | Feedback round 6 | Animated content swaps, sort arrows, Create payment as a pop-up |
| 14 | Feedback round 7 | Reliable copy, dropdowns above pop-ups, option icons, currency logos |
| 15 | Feedback round 8 | Mobile and tablet: scrolling tables, tab bar, hamburger, 16px fields, notifications |
| 16 | Feedback round 9 | Mobile polish, leave guard for unsaved changes, one-time passcodes |
| 17 | Feedback round 10 | Page skeleton while loading, Digital Assets Center wordmark, Niwan partner line |
| 18 | Feedback round 11 | Cardholder cards panel on Overview, reviewed as image mockups in four rounds before it was built |
| 19 | Export of round 11 | The whole prototype (pages, design system, docs) copied unchanged to `archive/v1-round11/` |
| 20 | Round 12: gap fill from the live portal | 30 December screenshots compared with the prototype; every missing feature, text and pop-up added in the design system: Checkout design, Payment links, payment link on the receipt, webhook wildcards and delivery queue, allowed offerings and Widget scope on keys, the ForumPay guide. Frozen in `archive/v1-round12/` |
| 21 | Portal v2 | Review of round 12: badges without the dot, status on the right of the amount, copy on every row of the link pop-up, "Checkout" in the sidebar, a cleaner Checkout page, "+n" chip lists, allowed offerings in a side panel |
| 22 | Round 13 | Issuer card art and tooltips, searchable country and phone selects with flags, selects fixed inside drawers, cardholder and card order screens rebuilt on the developers' APIs, the ordering steps and pay step from the old dev UI, a Balance page |
| 23 | Round 14 (current) | Checked every page against the API handoff and the real portal's screenshots (saved in `final-screenshots/`): payments, developer settings, webhooks, Docs and the card program brought in line; invented features removed or marked as proposals |

## 4. Baseline: the old portal

The starting point was the existing Partner Portal (portal-dev), captured in November 2026.

| # | Screen | File |
| --- | --- | --- |
| 1 | Login | `01-login.png` |
| 2 | Merchant overview | `02-overview.png` |
| 3 | Transactions | `03-transactions.png` |
| 4 | Transaction receipt ("Status lookup") | `04-transaction-receipt.png` |
| 5 | Payment sandbox | `05-payment-sandbox.png` |
| 6–8 | Card program: Axys, Hypercard, Interlace | `06-…`, `07-…`, `08-…` |
| 9 | Webhooks | `09-webhooks.png` |
| 10 | API documentation | `10-api-documentation.png` |
| 11 | Developer settings | `11-developer-settings.png` |

### Problems we found

| Area | Problem | Why it matters |
| --- | --- | --- |
| Identity | Three product names: "Digital Asset Center" (login), "PORTAL-DEV Portal", "Partner Portal" | Users are not sure which product they are in |
| Environment | Breadcrumb says LIVE, but the same app has a Sandbox page and a "dev/demo" key override | In payments, people must always know whether real money moves |
| Text | Almost everything is uppercase: nav, labels, buttons, table headers | Nothing stands out; harder to read |
| Colour | Orange used for primary buttons, links, amounts, IDs, warnings and "Rotate" | Actions and data look the same; the primary action is lost |
| Warnings | Orange and amber panels compete with the brand colour | Warnings look like branding |
| Overview | Gross volume has no currency and seems to add USD and USDC; no time range | Numbers cannot be trusted or compared |
| Overview | "64% success rate, Optimal performance" next to "16 out of 49 total" (about 33%) | Metrics contradict each other |
| Overview | Donuts show shares but no values; no trend, recent activity or problems | Nothing to act on |
| Transactions | Request ID (the best lookup key) truncated; order reference takes a wide column; amounts not right-aligned | Lookups are slow |
| Transactions | No date filter, export or visible pagination; failed rows give no reason | Support work needs other tools |
| Receipt | No timeline, failure reason, fees, net amount, provider reference, webhooks, raw payload, copy buttons, refund or cancel | Investigation ends in a dead end |
| Card program | Navigation by issuer; all three pages are the same locked screen asking for a key | Vendor-first navigation, dead ends |
| Developer | Webhooks reachable from two places | Duplicate paths |
| Developer | "Local session API key override" exposed as a product feature; pasting raw keys into the browser | Internal tool shipped to partners; security risk |
| Webhooks | Four buttons per row (Edit, Disable, Rotate, Delete), inline Delete | Visual noise; easy to delete by mistake |
| Webhooks | Event subscriptions shown as a bare `*` | Users cannot see what they subscribed to |
| API keys | No created or last-used dates, no reveal-once secret, no revoke confirmation | Unsafe key lifecycle |
| Users | Finance and admins not served at all (no reports, no team or security) | Two of four user types have no home |
| Login | Left half mostly empty | Weak first impression (later decided to keep the login as is, see step 7) |

## 5. Principles

We agreed on seven principles before drawing anything. Every later decision refers back to them.

| # | Principle | What it means in the UI |
| --- | --- | --- |
| 1 | **Always show the environment** | One Test mode switch in the header and a visible strip in Test mode. No separate Sandbox page |
| 2 | **One primary action per screen** | Orange is reserved for that action. Status uses its own palette (success, warning, danger, info, neutral) |
| 3 | **Sentence case** | No all-caps labels. Uppercase only for codes such as `PAID` and `FIAT_CARD` |
| 4 | **Numbers need context** | Every metric shows currency, time range and change against the previous period, and every rate shows its counts |
| 5 | **Organise by task, not by vendor** | Providers and issuers are filters and columns, not navigation items |
| 6 | **Every ID is copyable, every list is searchable** | Copy buttons on all IDs; a search box on every list; ⌘K across the app |
| 7 | **Destructive actions are confirmed** | They live in overflow menus and open a confirmation that repeats what will happen |

## 6. References and the moodboard

### 6.1 First pass

Before the moodboard we built a single-file Overview prototype with a sidebar to test the principles quickly (now in `archive/v0/prototypes/`), and collected first ideas in a Figma frame named "Insprations". This confirmed the layout (sidebar, page head, KPI row, chart, recent payments) but the visual style was still generic.

### 6.2 The Figma moodboard

The Figma file `Portal-Dashboard`, page *moodboard*, holds:

- **About 67 Gumloop screens.** Chosen because Gumloop's dashboard is calm, dense and readable, with a style suited to a tool people use daily.
- **Resend login references**, for the sign-in flow.

The Gumloop website itself was not reachable during the work, so we did not copy from live pages. Instead, **we measured the screenshots** and turned the measurements into tokens:

| Observation | Measured value | Used as |
| --- | --- | --- |
| Neutral, slightly warm greys | Grey scale steps | `color.neutral.*` primitives |
| Body type | 14px | `type.body-size` |
| Nav item height | 28px | Nav tokens |
| Corner radius | 8–10px | `radius.8`, `radius.10` |
| Separation | 1px borders, no shadows | `border.width`, the no-shadow rule |
| Detail views | Right-side drawers | `Portal.drawer` |
| Filters | Segmented controls with counts | `segmented` component |
| Empty states | Dashed border, icon, one sentence, one action | `empty` component |
| Dark mode | A measured dark palette with clear layer steps, not pure black | `semantic.dark` |

What we kept from Portal rather than the references: the **orange brand accent** and The Orange Card identity.

## 7. The design system

### 7.1 v0.1 tokens

The first token set (`archive/v0/tokens.json`, `tokens.css`) came from a Figma export. It defined the orange brand (`#FF6F00`) and one important rule: **text on orange must be dark**. Near-black (`#171717`) on orange is 6.42:1; white is 2.79:1 and fails WCAG AA. It also stated that Live/Test and status must never rely on colour alone, and that currencies must not be added together without a defined conversion.

### 7.2 v1.0

| Decision | Rationale |
| --- | --- |
| **Three tiers**: primitives, semantic (light and dark), components | A change at one level flows down. Designers can change a role ("primary action") without touching every component |
| **References stay live** (`var()`), with a build script that fails on broken references | Tokens can be tuned in the browser; no silent drift |
| **No shadows** | Matches the references; 1px borders and background steps are clearer in both themes and simpler to keep consistent |
| **Orange as the brand accent**, not the whole palette | Keeps the brand, frees orange to mean "primary action" and "selected" |
| **Status palette** separate from the accent | Warnings no longer look like branding |
| **Inter and JetBrains Mono, self-hosted** | Inter is readable at 13–14px with tabular figures for money; JetBrains Mono for IDs and code. Self-hosting means no third-party requests and a strict CSP |
| **Strict CSP** and no `innerHTML` | Security is part of the design in a payments product |
| **Light and dark** from day one | Developers and operations staff often work in dark mode |

### 7.3 Sign-in kept as it was

The user asked to keep the original login (v0.14) untouched. So `pages/login.html` keeps its own design, and the moodboard references were used for internal pages only. Later rounds added only a demo redirect to Overview after sign-in.

### 7.4 The wordmark

The first wordmark was The Orange Card, rebuilt from Figma as live text: Archivo at 125% width, "THE" above "ORANGE CARD".

In round 10 it was replaced by **Digital Assets Center**, text only on one line: **DIGITAL ASSETS** in Archivo Black and CENTER in Archivo Light, still at 125% width. The dashboard sidebar shows "Niwan · Partner ID #126751" under it. The collapsed sidebar shows a plain "D". On phones the wordmark is smaller in the sign-in bar (10px) and the document top bar (12px), so it never overlaps Back or scrolls the page sideways.

## 8. Feedback rounds

Rounds are listed in order. Later rounds sometimes reverse earlier decisions (for example orange primary buttons in round 3 became graphite in round 5, and stacked mobile tables became scrolling tables in round 8). Section 2 shows where everything landed.

### Round 1: build-out

After v1.0 we built the rest of the product:

- **Lazy loading with skeletons** on every data section, so pages feel fast and nothing jumps.
- **All sidebar pages (15)**: Overview, Transactions, Payouts, Refunds, Cardholders, Card orders, Issuers, Reports, API keys, Webhooks, Event logs, Docs, Team, Settings, Contact support.
- **The Orange Card wordmark** from Figma.

### Round 2

| Feedback | Change |
| --- | --- |
| Titles too large | Page titles reduced to 20px medium |
| Need a proper header | A header with breadcrumbs (section › page), search (⌘K), a Stripe-like **Test mode** switch and a **New payment** button |
| Workspace block in the sidebar adds nothing | Removed |
| Background jumps when overlays open | Fixed scroll locking so the page behind does not shift |
| Overlays feel abrupt | Smoother enter and exit animations, blurred backdrop |
| Drawers awkward on phones | **Bottom sheets** on mobile, with drag to close |
| Buttons feel flat | **Duolingo-style buttons**: a solid bottom edge that sinks on press |
| Copy gives no feedback | Copy buttons show a check and a toast |
| Boxes inside boxes | Removed nested cards; sections separate with spacing and dividers |
| Card brand unclear | **Visa and Mastercard marks** next to issuers and cards |
| Countries as codes | **Country flags** with names |
| Empty inputs give no hint | **Placeholders everywhere**, with realistic examples |
| Support form is a whole page | The Support request is now a **pop-up** (drawer) |

### Round 3

| Feedback | Change |
| --- | --- |
| Primary buttons should be orange and feel tactile | **Orange primary buttons with a true Duolingo lip** (a darker orange edge that the button presses into) |
| Sidebar toggle hard to find | **Toggle moved to the header**; the collapsed sidebar shows **square items with tooltips** |
| Native dropdowns look out of place | **Custom dropdowns** styled like our menus, keeping the native select underneath |
| Cardholder lists feel anonymous | **Cardholder avatars** |
| Tables need more precise filtering | **Column filters**: text contains, number min/max, date from/to, options; chips for active filters; a bottom sheet on phones |
| Theme switch bug | Fixed: previewing a theme in the design system site no longer changes the app's saved theme |
| Copy feedback still too subtle | **Check icon** on the copy button plus a toast |
| Demo sign-in goes nowhere | **Login redirects** to Overview for the demo |
| Charts feel stiff | **Smooth charts**: area chart in the moodboard style, smooth draw, morph between ranges and hover |
| Design system hard to browse | **Design system site** with a sidebar and every component's states |
| Browser right-click menu is generic | **Custom right-click menu** with actions that fit what was clicked |
| Teams need written guidance | **These docs**: API, frontend and design process |

### Round 4: tactile buttons and polish

| Feedback | Decision |
| --- | --- |
| Follow the tactile button reference (coloured fill with a thick darker lip) | All buttons get a 4px lip, a 12px radius and bold labels. Orange is the main action colour. |
| Gray only for Create payment | A dedicated `btn--neutral` (graphite) is used solely for Create payment and New payment, so the most frequent business action is recognisable everywhere without competing with each screen's orange primary action. (Round 5 made every non-header primary graphite too.) |
| Header layout: elements opposite each other | Page title and description on the left, actions on the right, vertically centred. On phones actions stay opposite the title as square icon buttons. |
| Icon-only and square buttons on mobile | Icon buttons drop their visible text on phones. Screen readers still announce the label. |
| Context menu should depend on where you click | The menu is contextual (row, header, value, link, selection, background) and keeps only high-priority actions. Theme switching was removed from it. |
| Login logo alignment | The wordmark moved into the top row, centred and aligned with Back and Partner operations, at a smaller size. |
| "Connected" too large | KPI status text uses 16px. |
| Default scrollbars looked heavy | Thin, rounded, token-coloured scrollbars on both axes. |
| Quota should warn near the limit | The usage meter turns amber at 75% and red at 90%, using design-system status colours. |
| Theme choice | Settings → Appearance: Light, Dark or System (default, follows the device). |

### Round 5: focus the orange, stabilise navigation

| Feedback | Decision |
| --- | --- |
| Remove Create payment from page headers; keep only "+" in the app bar | One always-available "+" (New payment) in the app bar, with no duplicates in page headers. |
| Only page-header buttons should be orange, with white text | Orange marks the page's main action. All other primary buttons are graphite, so orange stays rare and meaningful. White text on orange (orange-600) is the requested style. It is about 3.3:1 contrast, so labels stay bold. |
| API requests meter needs three states | Green under 75%, orange from 75%, red from 90%. |
| The sidebar opened and closed when navigating while collapsed | The collapsed state is applied before the page paints, so the layout stays still between pages. |
| Docs contents list too close to the header | It sticks 24px below the app bar. |
| Remove Light/Dark from the sidebar | Theme lives only in Settings → Appearance. |

### Round 6: motion for change, sorting, pop-up create

| Feedback | Decision |
| --- | --- |
| Content that changes in place (e.g. the Docs explorer endpoint) should animate | One shared fade-and-rise for replaced content, used across drawers, pop-ups, tables, tabs and the explorer. |
| Sorting by highest or lowest should use an arrow | Number and date columns in every table get a header arrow (↕ / ↑ / ↓) that cycles ascending, descending and original order. |
| "+" should open a pop-up, not a side panel | Create payment opens as a centred pop-up. On phones it stays a bottom sheet for reachability. |

### Round 7: copy, dropdowns in pop-ups, option icons

| Feedback | Decision |
| --- | --- |
| Icon-only copy buttons sometimes did nothing | One shared copy handler for every copy button, with a fallback where the browser blocks the clipboard. Copying inside a table row still never opens the row. |
| A dropdown inside the Create payment pop-up opened behind it | Dropdown lists, menus and filter popovers open in the browser's top layer, above any pop-up or drawer. |
| Options are hard to scan | Every dropdown option gets an icon: flags for fiat currencies, the USDT and USDC marks, Visa or Mastercard for issuers, line icons for routes, networks, support topics, roles and report types. |
| Overview share lists are plain text | Currency logos and route icons beside each share. |

### Round 8: mobile, tablet and notifications

| Feedback | Decision |
| --- | --- |
| Test switch needs a label on mobile | A short "Test" label beside the switch. |
| Login theme toggle overlapped the logo on mobile | It moved to the right of the top row; the logo stays centred. |
| Tables lost their structure on mobile | Tables keep columns and scroll sideways inside their card. Scanning columns matters more than avoiding a swipe. |
| Notifications | An animated bell in the header with an unread count. A panel (desktop) or bottom sheet (phone) shows the latest items, linked to a full Notifications page with filters, mark as read and delete. |
| Hamburger for the menu on mobile | The header toggle shows a hamburger on phones and tablets. |
| Bottom sheets scrolled sideways; inputs zoomed in | Sheets clamp their content width. Fields use 16px text on phones, which prevents iOS zoom. |
| PWA-style menu | A bottom tab bar on phones (Overview, Payments, Cards, Developers, More) in the existing visual language: neutral surface, hairline border, accent pill for the active tab. |
| Tablet | Hamburger plus drawer navigation, wider gutters, header search with label, tables scroll inside cards. |

### Round 9: mobile polish, safety and OTP

| Feedback | Decision |
| --- | --- |
| Dropdowns on mobile didn't open below the field | Dropdown lists stay anchored under their field. Only action menus use the bottom sheet. |
| No orange in the mobile menu | The active tab and menu item use the text colour with a neutral pill, like the logo. |
| Tab underline misaligned on mobile | The indicator scrolls with the tab strip; the active tab scrolls into view. |
| Notification icon should animate on hover | The bell rings once on hover; notification icons pop. |
| Smaller theme toggle on login | Reduced to 48×26. |
| Warn before leaving unsaved changes | Pop-up: Save and leave, Leave without saving, Stay on page. The browser prompt covers reload or close. |
| OTP section in Settings | One-time passcodes card: authenticator app (TOTP) setup with verification, backup codes, support verification code. |

### Round 10: loading state and new wordmark

| Feedback | Decision |
| --- | --- |
| Pages flashed squeezed text for a moment when navigating | `.main` is pinned to its grid column, and until `layout.js` mounts the shell the page shows a skeleton: sidebar and app bar placeholders plus a pulsing title and two cards. |
| Replace The Orange Card logo with "Digital Assets Center" | New wordmark in the same Archivo style, in the dashboard, sign-in, review hub, documents and design system. |
| Add "Niwan and ID partner" in the dashboard | A subtitle under the wordmark in the sidebar, hidden when collapsed. |
| The partner ID must be numeric, like #126751 | The subtitle reads "Niwan · Partner ID #126751", with tabular figures. |
| Partner logo to the left of Niwan | A 16px round partner logo before the name. Until the logo file arrives it shows the initial "N"; set `PARTNER.logo` in `layout.js` to the image path to swap it in. |
| No background on the active tab in the phone tab bar | The active tab is marked by the text colour only (dark icon and label); the grey pill is gone. |
| Logo as text only, on one line | DIGITAL ASSETS (Black) + CENTER (Light) on one line; the collapsed mark is a plain "D" with no box. |
| Smaller logo on mobile sign-in and sign-up | 10px on phones. |

### Round 11: cardholder cards on Overview

The product manager asked for a faster way to reach users' card numbers, card orders and cards from the main page. It was reviewed as images first, with no code changes, then built.

| Feedback | Decision |
| --- | --- |
| Reach card numbers, orders and cards from the main page | A panel on Overview. First mockups had tabs and a search over everything |
| No tags or search; keep it aligned; specs under the line chart | Removed tags and search; tried several layouts below the chart |
| Show the card itself, standard card shape, design-system colours, click to flip and copy | ID-1 card (85.6 × 53.98, 12px radius) in `neutral-900` with a `neutral-780` border; the back shows number, expiry and CVV, each with copy |
| Put the card next to the line chart; show that it flips | The panel sits beside "Volume over time"; "Click the card to flip" under it |
| No Flip button; an eye on the card to show the number; a blur toggle | Click the card to flip; the eye on the number row |
| Remove the limit from the back | The back shows number, expiry and CVV only |
| Use cardholders' cards instead of the partner's own card | One card per cardholder, newest first, with "n of N" |
| Search users, arrow keys between them, Freeze, Copy and Hide on the card, header aligned with the chart | Search box (name, email, last 4) with ↑ ↓ Enter Esc; ‹ › buttons and ← → keys; actions on the card; the header uses the same title and `t-meta` link as the chart card |
| Borderless icons, eye on the right under Freeze, remove Hide | Copy and Freeze top right, the eye under Freeze, all borderless; the Hide (blur) button is gone |

Built in `pages/js/overview-cards.js`. Full numbers need a new, audited back-end call (`POST /cards/{cardId}/details`, `cards:reveal`), see `docs/API.md` 8.6. The phone layout of the panel is still to design; for now it stacks under the chart.

### Round 12: what the live portal has that the prototype did not

The team reported that the redesign did not match the portal partners use today. We saved 30 screenshots of the live portal from December 2026 (`Last version design/2026-12-update/`), froze the round 11 prototype in `archive/v1-round11/`, and compared the two screen by screen. Everything the live portal shows that the prototype lacked was added, rebuilt with the design system rather than copied.

| Seen in the live portal (screenshot) | Round 12 decision |
| --- | --- |
| Checkout Design page: theme, corners, brand, card payment page, links, live preview, server snippet (08 to 10) | New page **Payments → Checkout design**. Five theme tiles, three corner radio cards, display name (60), accent with picker, hex and seven swatches, logo (none, upload ≤ 24 KB, https link), card payment page (Platform default, Our branded page, Crossmint's page), support and terms links. A live preview repaints on each change; the design-system save bar shows Reset and Save design only when something changed |
| "Crypto for buyers without crypto" with feature flags and on-ramp sessions (08) | First card on Checkout design: the two flags as badges (set by the platform team, read only), the on-ramp explanation and a sortable, filterable sessions table |
| "Make the checkout yours" banner on Overview (01) | A dismissible suggestion card at the top of Overview with Customize design. Hiding it is remembered in this browser only |
| Payment Links page: new link form and your links with Payments and Switch off (11, 12) | New page **Payments → Payment links**. The form validates title and amount; the ways of paying follow the currency. Each link shows "n paid of m opened", amount received and status; Payments expands a table of checkouts with a link to the transaction; Switch off asks first. A new link opens a "Your link is ready" pop-up with Copy link |
| Receipt: Payment link & customer, Completed time (06, 07) | The payment drawer on Transactions gets a **Payment link & customer** section (customer name or "Not given", email, checkout opened, amount, try number, link, status, amount on the link, way of paying, usage, link URL with copy, Open payment links) and a Completed or Closed time. `?open=` opens a payment straight from Payment links |
| Webhook edit: status radio, 100-character description, presets, "Everything" and object wildcards, OTP marker (17, 18) | The add and edit drawer now has Enabled / Disabled with its warning, presets (All events, Payments only, Cards only, Clear), "Everything (including event types added later) `*`", one `object.*` box per object, and 11 objects of event types including cards, card transactions, deposits, balance entries, widget and on-ramp sessions. `card.otp_code` carries an OTP badge |
| Global delivery queue with filters, attempts and Retry delivery (16, 19) | A **Delivery queue** table under the endpoints: status and endpoint ID filters, Refresh queue, attempts as "n / 5", next try or delivered time, last HTTP response, Retry delivery on dead letters |
| API keys: Widget API scope, 100-character label, "Edit allowed offerings" with Unlimited and provider groups, "I have copied this key" (28 to 30) | Widget scope; label up to 100; the create drawer and a new **Edit allowed offerings** pop-up share one picker: Unlimited, or providers with "(all offerings)" and single offerings (including the Crossmint on-ramp). The table shows Unlimited or the first entry and a count. The reveal checkbox reads "I have copied this key and stored it safely" |
| API documentation: ForumPay guide with tabs, Copy as Markdown and 12 sections (20 to 27) | Docs gains guide links, Copy as Markdown and the full ForumPay guide: how the API is organised, find what you can use, price it, three ForumPay options, statuses, follow, cancel, withdrawal, fees, widget, errors and retries with the rate limit, and the go-live review checklist |
| Payments (Sandbox) and the card program "B2B auth required" screens (02, 13 to 15) | Not rebuilt. Test mode, the New payment pop-up, the Docs explorer and the Issuers page already replace them (section 10) |
| Local session API key override (28) | Not rebuilt. It stores a raw key in the browser; the explorer uses the session in Test mode instead |

Two rules from earlier rounds changed: wildcard webhook subscriptions are now allowed as an explicit, labelled choice (round 1 had removed them), and offering limits on keys became editable after creation.

### Portal v2 (current): review of round 12

Round 12 is frozen in `archive/v1-round12/`. The review of its screenshots asked for these changes; all are made in the design system first, so every page picks them up.

| Feedback | v2 decision |
| --- | --- |
| Remove the dot from the badges | Badges keep their tinted fill and colours; only the dot (and its pulse on Pending) is gone, so a badge holds just its text. A first try with dashed outlines was rolled back: the badge design stays as it was |
| "Paid" should sit at the right, level with the amount | `.amount-hero > .badge` sits at the right edge in every drawer that opens with an amount: payments, payouts, refunds, card orders, settlements, the payout review and the create-payment summary |
| "Your link is ready": add Done and copy on every item | A dedicated pop-up: Title, Amount and Link each have their own copy button; the link stays on one line with an ellipsis. Footer: Copy all (title, amount and link as text) and Done (primary). Long values in every other confirm pop-up now wrap instead of spilling out |
| "Checkout design" is too long in the sidebar | Renamed to **Checkout** in the sidebar, breadcrumb, page title, hub and links. The file stays `checkout-design.html` so old links keep working |
| The Checkout form should be cleaner and more creative | One "Look and feel" card with five numbered steps (theme, corners, brand, card page, links), label on the left and controls on the right. Theme tiles draw a tiny checkout inside each gradient; corner options show their name on top and a field and a Pay button with that radius at the bottom of the box. The preview sits in a browser window on a dotted canvas, with chips for the applied choices. The server snippet is a collapsed "Open a checkout from your server" section |
| Issuer cards: spacing, and too many chips | The issuer header keeps one line (the program name truncates, full name on hover), the stats sit above a divider, and sections have even spacing. Currencies show three and events one, then a "+n" chip; hovering, focusing or clicking it opens the rest |
| Edit allowed offerings is not right as a pop-up | It opens in the right-hand side panel, like Create key. Two choices first (Unlimited, or only the ones I choose), then search and one section per provider with an "All, incl. new ones" switch, a live "n of m" count and a summary line |
| Webhook events column: too many chips | One event, then "+n" with the rest in a small list. `*` shows as one chip, "All events *" |

## 9. Key decisions and rationale

| Decision | Alternatives considered | Why we chose it |
| --- | --- | --- |
| One name: **Portal** by The Orange Card | Keep "Digital Asset Center" or "Partner Portal" | One name everywhere removes doubt about where you are. The final brand choice is still open (section 15) |
| **Test mode switch** in the header, plus a strip | Separate Sandbox page; environment in the breadcrumb | Matches Stripe, which many developers know. The strip makes Test impossible to miss; Live is the plain default |
| **No Sandbox page** | Keep it next to Test mode | Test mode and the Docs API explorer cover it without a second way to pay |
| **Remove the key override** | Hide it behind a flag | It exposed raw keys in the browser. The explorer uses the session in Test mode instead |
| **Orange only on page-header actions**, with white text; graphite primary buttons everywhere else | Orange primary buttons everywhere with dark text (rounds 3 and 4) | Orange marks the page's one main action and stays rare. White on orange-600 (about 3.3:1) was the requested style, so labels are bold; it is a known contrast trade-off |
| **Neutral interface**, orange only for header actions and small accents | Orange accents across the UI | Principle 2: data and status stay readable |
| **One "+" for New payment** in the app bar, opening a pop-up | A Create payment button in every page header; a side drawer | Always reachable without repeating it; a pop-up suits a short, focused form |
| **Theme in Settings → Appearance** (Light, Dark, System) | A switch in the sidebar | One clear place; System follows the device by default |
| **Tables scroll sideways on phones** | Stacked label and value rows (rounds 2–7) | Columns stay comparable, and filters and sorting work the same at every size |
| **Tab bar on phones** | Only the hamburger menu | The four main sections are one tap away, like an installed app |
| **Drawers for details** instead of detail pages | Separate receipt page | The list keeps its filters and scroll; investigation is faster |
| **Issuers as filters**, plus one Issuers page for connection status | One page per issuer | Principle 5. The Issuers page turns the old dead ends into a fix: it explains the missing `CARDS` scope and links to create a key with that scope |
| **Overflow menus** for row actions | Buttons per row | One menu replaces four buttons; Delete moves away from the pointer and is confirmed |
| **Explicit event lists by default; `*` and `object.*` as a labelled choice** (round 12) | Explicit lists only (rounds 1 to 11); wildcards only | The live portal offers wildcards and partners rely on them. The form names what they include ("including event types added later") and greys out the boxes they already cover, so the choice stays visible |
| **Reveal-once secrets** | Show keys any time | Standard practice; limits damage from a shoulder-surf or a leaked screen |
| **Payout approval over 1,000** by a second person | No approval; approval for every payout | Protects larger irreversible crypto transfers without slowing small ones |
| **Success rate with counts** ("32.7%, 16 of 49 payments") | Rate only | Fixes the old 64% vs 16 of 49 contradiction and shows sample size |
| **USD equivalent** totals labelled as such | Summing currencies silently | Honest; the conversion rule is an open question |
| **Sentence case** everywhere | Title case or uppercase | Easier to read, calmer, consistent with the references |
| **No shadows** | Elevation shadows | Cleaner in dark mode; borders carry the structure |
| **Lazy sections with skeletons** | Full-page spinner | Shows structure at once; sections load independently and fail independently |
| **Custom dropdowns over native selects** | Native selects | Visual consistency in both themes; the native select stays underneath for forms and accessibility |
| **Contextual right-click menu** | Browser default; one fixed menu | Only the actions that fit what was clicked (row, header, value, link, selection, background); Shift + right-click still opens the browser menu, and inputs keep it |
| **Ask before leaving unsaved changes** | Silently discard; autosave | Settings changes are deliberate; a pop-up offers Save and leave, Leave without saving or Stay |
| **Cardholder cards beside the chart on Overview** | A separate Cards page only; a table of cards on Overview | Support usually needs one cardholder's card quickly. Search and ← → reach it in seconds, and the card shows what the cardholder sees |
| **Full card number only on request, for 30 seconds** | Always visible; never visible | Lets support help a cardholder while keeping card data out of sight, storage and logs. Every view and copy is audited, and only Admins have `cards:reveal` (proposal) |
| **Badges without a dot** (v2) | Filled badges with a dot | The fill and the word already carry the status; the dot added noise in dense tables |
| **"+n" chip lists** (v2) | Wrapping every chip | Rows keep one height and cards keep their layout however many events, currencies or offerings there are; the rest is one hover or tap away |
| **Checkout design as its own page with a live preview** (round 12) | A tab in Settings | It is a brand task with many visual choices; a side-by-side preview shows the effect of each one before anything is saved |
| **Payment links under Payments** (round 12) | Under Developers; inside Transactions | Links need no integration, so non-developers use them; their payments also appear in Transactions and webhooks |
| **One offering picker for create and edit** (round 12) | Offerings only at create time | Teams often need to narrow a key after it is live; the same Unlimited / provider / offering structure is used both times |
| **Static HTML prototype, no framework** | React prototype | Anyone can open and review it; the production team chooses the framework later |

## 10. Old to new, page by page

| Old page | New location | What changed |
| --- | --- | --- |
| Login ("Digital Asset Center") | Sign in (`login.html`) | Kept as the original v0.14 design on request; now redirects to Overview in the demo |
| Merchant overview | Home → Overview | "Make the checkout yours" suggestion (round 12); range control (7, 30, 90 days); volume with currency (USD equivalent), period and change; success rate with counts; paid payments with failed or pending; scrubbable volume chart; share bars with values instead of donuts; recent payments with status filter; cardholder cards panel beside the chart (search, ← →, Copy, Freeze, show number, flip) |
| Transactions | Payments → Transactions | Request ID first and copyable; search by request ID, reference, email or provider reference; status segments with counts; route, method and date filters; column filters; right-aligned amounts with currency; pagination; CSV export |
| Receipt ("Status lookup") | Payment drawer on Transactions | Timeline, failure reason, completed time, payment link & customer, amounts with fee and net, provider reference, webhooks sent, raw response, copy buttons, refund, cancel, "Ask support" for failures |
| Checkout Design | Payments → Checkout | Round 12, redesigned in v2: same choices as the live page, in design-system controls, with a live preview, the on-ramp flags and sessions, and the widget server snippet |
| Payment Links | Payments → Payment links | Round 12: new link form with validation, usage per link, expandable payments with links to transactions, Switch off with a confirm, ready pop-up with Copy link |
| Payments (Sandbox) | Removed | Replaced by the Test mode switch, the app bar's New payment pop-up and the Docs API explorer (Test only) |
| — | Payments → Payouts | New: balances, approval queue, payout timeline, new payout with address validation and network fees, approve, reject, cancel |
| — | Payments → Refunds | New: refund history, KPIs, refund-a-payment flow |
| Card program → Axys | Cards → Cardholders, Card orders (issuer as a filter) | Real lists instead of a locked screen |
| Card program → Hypercard | Same | Same |
| Card program → Interlace | Cards → Issuers | Connection status, test connection, explanation of the missing `CARDS` scope with a link to create the right key |
| — | Cards → Cardholders | New: KYC filters, avatars, flags, profile drawer with cards, freeze and unfreeze, suspend, add cardholder |
| — | Cards → Card orders | New: status timeline, tracking, retry or cancel, new order |
| — | Reports | New: exports, monthly statements, reconciliation of provider settlements |
| Webhooks (two entry points) | Developers → Webhooks (one entry point) | Endpoint count "4 of 10"; event chips, with `*` shown as "All events"; status, presets and wildcards in the form; global delivery queue (round 12); one overflow menu per row; detail drawer with masked signing secret (reveal for 10 s), rotate, deliveries, retry, test event; 7-day success rate |
| Developer settings → API keys list | Developers → API keys | Live/Test filter, scopes (Payments, Cards, Reports, Widget), allowed offerings editable after creation, IP allowlist, created and last used, reveal-once secret, rotate with 24-hour overlap, revoke with confirmation |
| Developer settings → key override | Removed | Security risk |
| Developer settings → redirect URL | Settings → Checkout | Success and cancel URLs with allowed return domains |
| — | Developers → Event logs | New: API request log with masked keys and live tail; events with delivery status |
| API documentation | Developers → Docs | Go-live checklist, Copy as Markdown, the ForumPay guide (round 12), widget guide, offerings table, code tabs (cURL, Node, Python, signature check), API explorer in Test mode |
| — | Team ("Invite your team") | New: members, roles, invites, permissions matrix |
| — | Settings | New: organization, security (2FA requirement, session timeout, IP allowlist, one-time passcodes, sessions), checkout redirects, notifications, appearance (Light, Dark, System), close account; warns before leaving unsaved changes |
| — | Notifications | New: bell with unread count in the app bar, panel or sheet with the latest items, full page with filters, mark read or unread, delete |
| — | Contact support | New: request form as a drawer, tickets with threads, system status, contacts |
| — | Header | New: sidebar toggle, breadcrumbs, search (⌘K), notifications bell, Test mode switch, icon-only "+" New payment (pop-up) |
| — | Phone tab bar | New: Overview, Payments, Cards, Developers, More |

## 11. Information architecture

```flow
title: Information architecture
(Sign in, 2FA, OAuth, reset or accept invite) -> Portal shell: sidebar, breadcrumbs, ⌘K search, bell, Test mode, + New payment
[Which area?]
  |Home| Overview
  |Payments| {Transactions: payment drawer, refund, cancel; Payouts: approval queue; Refunds; Payment links; Checkout}
  |Cards| {Cardholders: cards, freeze, suspend; Card orders; Issuers: connection, test, Cards scope}
  |Reports| {Exports; Statements; Reconciliation}
  |Developers| {API keys; Webhooks; Event logs: requests and events; Docs: API guide, Product, Frontend, Backend}
  |Sidebar footer| {Invite your team; Settings: organization, security, checkout, notifications, appearance; Contact support}
  |App bar| {Notifications: bell panel and full page; Create payment pop-up}
```

Pages also point to each other where a task continues elsewhere:

```flow
title: Shortcuts between pages
(A signal on one page)
[Where does it start?]
  |Overview: failed payment| Transactions, filtered to Failed -> |ask support| Contact support
  |Overview: checkout suggestion| Checkout
  |Payment links: a link payment| Transactions, that payment's drawer
  |Transaction: paid through a link| Payment links
  |Issuers: missing scope| API keys, ?scope=cards
  |Docs: checklist steps| {API keys; Webhooks}
  |Bell: any notification| The record's deep link
```

Differences from the IA proposed in `PROJECT_DESCRIPTION.md`:

- **Home** has only Overview. "Getting started" became the go-live checklist on Docs; Alerts became notification rules in Settings, delivered to the bell and the Notifications page.
- **Phones** get a bottom tab bar with the four main sections; everything else is under More.
- **Payment detail** is a drawer, not a page.
- **Balances** sit on the Payouts page rather than as a separate page.
- **Cards** and the program overview are covered by Cardholders (cards in the profile drawer) and Issuers.
- **API explorer** is part of Docs.
- **Team** is in the sidebar footer as "Invite your team", to encourage adding colleagues.

### Key user journeys

These are the journeys the prototype is built around. Each one can be walked through in the review hub.

```flow
title: Sign in to Overview
(Open Portal) -> Sign in with email and password, Google or GitHub
[Two-factor on?]
  |yes| Enter the 6-digit code or a backup code
  |no| Continue
[Accepted?]
  |no| Inline error, 5 tries per 15 minutes -> @Sign in with email and password, Google or GitHub
  |yes| (Overview)
```

```flow
title: Help a cardholder with their card from Overview
(Overview: Cardholder cards) -> Search name, email or last 4 digits, or press ← →
[What does the cardholder need?]
  |their card number| Eye shows it, or Copy -> Hidden again after 30 seconds, view written to the audit log
  |expiry or CVV| Click the card to flip -> Copy a value -> |30 seconds| (Card flips back)
  |card lost or misused| Freeze -> Confirm -> (Card frozen, toast)
  |more detail| (All cardholders: profile drawer)
```

```flow
title: Investigating a failed payment
(Alert: bell, Overview or a success-rate drop) -> Transactions filtered to Failed -> Payment drawer: timeline and failure reason in plain English
[What does it show?]
  |customer paid twice after a retry| Refund the duplicate: amount, reason, review -> (Refund pending, toast)
  |route or provider problem| Contact support with the request ID -> (Ticket open)
  |customer gave up| (No action, it stays Failed)
```

```flow
title: Create payment
(+ in the app bar) -> Step 1: offering, amount, currency, reference
[Live mode?]
  |yes| Warning: this creates a real payment request
  |no| Test mode strip stays visible
Step 2: review amount, offering and environment -> |Create 25.00 USD| Sent once with an idempotency key
[Accepted?]
  |field error| @Step 1: offering, amount, currency, reference
  |yes| Step 3: request ID and payment link, both copyable -> (Toast: Payment created)
```

```flow
title: Payout approval over 1,000
(New payout) -> Amount, wallet address and network -> Review: fee, recipient gets, Live warning
[Over 1,000?]
  |no| Processing
  |yes| Awaiting approval, amount reserved -> Bell notifies Admin and Finance -> [Another person decides]
    |approves with 2FA| @Processing
    |rejects| (Cancelled, amount returned)
    |requester tries| Not allowed: someone else must approve
[Confirmed on chain?]
  |yes| (Paid)
  |no| (Failed, amount returned)
```

```flow
title: API key lifecycle
(Create key: name, scopes, environment) -> Confirm with 2FA -> Secret shown once: copy it now
[Stored on your server?]
  |no| @Rotate: a new secret is shown once
  |yes| Key active; only the key ID shows from now on
|later| Rotate: a new secret is shown once -> |24 hours| Old secret stops working
|when retired| Revoke, confirmed in a danger dialog -> (Requests fail at once)
```

```flow
title: Webhook failure and retry
(Event happens) -> Delivery sent to the endpoint
[2xx within 10 seconds?]
  |yes| (Delivered)
  |no| Retrying with backoff -> [5 attempts used?]
    |no| @Delivery sent to the endpoint
    |yes| Dead-lettered; endpoint shows Failing -> Bell: endpoint failing -> Partner fixes the endpoint -> |Retry in Webhooks| @Delivery sent to the endpoint
```

```flow
title: Go-live checklist
(Test mode) -> Create a Test API key -> Make a test payment -> Add a webhook endpoint and send a test event
[First three steps done?]
  |no| Request go-live stays disabled -> @Create a Test API key
  |yes| Request go-live -> Account manager reviews, about one business day -> [Approved?]
    |yes| (Live payments on)
    |changes needed| Fix and request again -> @Request go-live
```

```flow
title: Make a payment link and follow it (round 12)
(Payments -> Payment links) -> Fill title, currency, amount or "customer types it", way of paying
[Valid?]
  |no| Field errors; focus the first -> @Fill title, currency, amount or "customer types it", way of paying
  |yes| Make link -> Your link is ready: Copy link -> Send it to the customer
-> Customer opens it -> Checkout created; usage "0 paid of 1 opened"
[Paid?]
  |yes| Usage updates; the payment shows in Transactions with Payment link & customer
  |no| Customer opens it again (try #2) or the partner switches the link off
```

```flow
title: Brand the checkout (round 12)
(Overview: Make the checkout yours, or Payments -> Checkout) -> Pick theme, corners, name, accent, logo, card page, links
-> Live preview repaints; save bar: Unsaved changes
[Save design?]
  |Reset| Back to the saved design
  |Save| Validated (hex colour, https links, logo ≤ 24 KB) -> New checkouts use it; open ones keep their look
```

```flow
title: Unsaved changes and the leave guard
(Change a setting) -> Save bar: Unsaved changes, Discard or Save
[Leave the page?]
  |no| Save or discard in the save bar -> (Saved or reset)
  |yes| [Save changes before leaving?]
    |Save| Save, then leave
    |Leave| Discard and leave
    |Stay| @Save bar: Unsaved changes, Discard or Save
```

## 12. UX patterns and why

| Pattern | Where | Why |
| --- | --- | --- |
| **Environment switch and strip** | Header, every page | Principle 1. The strip names the consequence ("No real money moves"), not just the mode |
| **Live warning in money flows** | Create payment, new payout | A reminder at the moment of risk |
| **One primary action** | Page head, drawer footers | Principle 2. Users know what the page is for |
| **Review step before money moves** | Create payment, refund, payout, card order | Shows amount, currency, destination, fee and environment before submitting |
| **Confirm with details** | Every destructive action | Repeats the object and the effect ("Requests using this key will fail immediately"); focus starts on Cancel |
| **Overflow menus** | Table rows | Less noise; destructive items at the bottom, in red |
| **Drawers** | Details and longer create flows | Keep context; deep links reopen them (`?payment=req_…`) |
| **Pop-up** | Create payment, OTP setup, backup codes, support code | Short focused tasks in the centre of the screen |
| **Bottom sheets** | Drawers, pop-ups, dialogs and action menus on phones | Reachable with a thumb; drag to close. Dropdowns stay under their field |
| **Segmented filters with counts** | Status filters | Show the shape of the data before clicking |
| **Column filters with chips** | Tables | Precise questions ("amounts over 100 last week") without a query language; chips show what is active and remove with one click |
| **Sort arrows** | Number and date columns | ↕ / ↑ / ↓ shows the order at a glance; a third click restores the default |
| **Horizontal table scroll** | Phones and tablets | Columns stay aligned and comparable; the page itself never scrolls sideways |
| **Option icons** | Dropdowns | Flags, coin marks, card networks and topic icons make long lists faster to scan |
| **Copyable IDs** | Everywhere | Principle 6. IDs are what support and developers paste |
| **⌘K search** | Everywhere | Paste any ID and jump to it |
| **Timelines** | Payments, payouts, refunds, card orders, cardholders | Answer "what happened and when" in one place |
| **Failure reasons in plain English** | Payment, payout, refund, card order | The old portal showed only "Failed" |
| **Numbers with context** | Overview, KPI strips | Currency, period, change and counts |
| **Empty states with an action** | Every list | Never a blank table; the next step is one click away |
| **Skeletons** | Every data section | Shows the layout at once; no layout jump |
| **Inline section errors with Try again** | Every lazy section | One failing section does not break the page |
| **Reveal-once secrets** | API keys, new webhook endpoints | Security by default |
| **Save bar and leave guard** | Settings | One save for all tabs; clear unsaved state; discard option; a warning before leaving with unsaved changes |
| **Notifications bell** | App bar, every page | Problems that need action (approvals, failing endpoints, quota) find the user |
| **Usage meter levels** | Sidebar | Green, orange at 75%, red at 90%: a warning before requests are refused |
| **Animated content swaps** | Drawer steps, tables, tabs, explorer | A short fade-and-rise shows that content changed in place |
| **Placeholders with real examples** | All inputs | Show the format (`ORD-10493`, `25.00`, `TQn9Y…`) |
| **Validation on submit with specific messages** | All forms | Less noise while typing; messages say how to fix it |
| **Toasts for success** | After actions | Quiet confirmation; errors stay inline |
| **Tactile buttons** | Every button except ghost | The lip makes actions feel physical and obvious |
| **Contextual right-click menu** | Dashboard pages | Fast copy, open and filter actions for power users, fitted to what was clicked |
| **Phone tab bar** | Phones | Main sections one tap away; More opens the full menu |
| **Payout approval by a second person** | Payouts | Four-eyes check on large irreversible transfers |
| **Go-live checklist** | Docs | Turns onboarding into four concrete steps |

## 13. Accessibility decisions

- **Contrast**: graphite buttons with white text pass AA. Page-header actions use white on orange-600 (about 3.3:1) as requested, with bold labels; this is below AA for small text and is the one known exception. Status colours have text badges, so colour is never the only signal. Both themes target WCAG 2.1 AA.
- **Sentence case** improves readability for everyone, including people with dyslexia.
- **Keyboard**: every control is reachable with Tab; segmented controls, tabs, menus, the custom dropdown and the chart scrubber work with arrow keys; Esc closes every overlay.
- **Native `<dialog>`** for drawers, confirms and the palette, so focus is trapped and returns to the opener.
- **Safe defaults**: destructive confirms focus Cancel first.
- **Labels**: every input has a visible label; icon buttons have names; table rows that open drawers say what they open.
- **Live regions**: toasts are polite; section errors use `role="alert"`; loading sections use `aria-busy`.
- **Charts** have a text readout and keyboard scrubbing.
- **Tooltips** on the collapsed sidebar appear on focus as well as hover.
- **Icon-only buttons** on phones keep their text for screen readers; the "+" is "New payment" and the bell reads its unread count.
- **Sortable headers** announce their order with `aria-sort`.
- **No zoom surprise**: fields use 16px text on phones.
- **Reduced motion** turns off count-ups, chart drawing, slides and shimmer.
- **Flags** have accessible country names, or are hidden when the text already names the country.

Not yet verified: a full screen reader pass (VoiceOver, NVDA) and an automated axe scan.

## 14. Responsive decisions

| Width | Behaviour | Why |
| --- | --- | --- |
| > 1100px | Full layout, KPI rows, two-column grids; the sidebar can collapse to icons | Desktop is the main context for operations and finance |
| ≤ 1100px | KPI strips wrap, grids stack | Avoid cramped numbers |
| ≤ 860px | Sidebar becomes a drawer opened from a hamburger in the app bar; tables keep their columns and scroll sideways inside their card; the current menu item uses the text colour, not orange | One toggle in the same place at every size; columns stay comparable |
| 601–860px | Wider gutters; search keeps its label | Tablets have room for it |
| ≤ 600px | Tab bar at the bottom; drawers, pop-ups and dialogs become bottom sheets; action menus dock to the bottom while dropdowns stay under their field; 16px fields; square icon-only buttons in headers; "Test" label on the switch | Thumb reach; no input zoom; the header fits one row |

Rules: no horizontal page scroll at 390px (tables, code and tabs scroll inside themselves); long values wrap or truncate with an ellipsis and stay copyable; the header keeps search, the bell, Test mode and New payment reachable on phones.

## 15. Open questions

From `PROJECT_DESCRIPTION.md` and the work since:

1. **Metric definitions.** How exactly are success rate and gross volume calculated? Which statuses count, and how are USD, USDC, USDT and AED combined? The prototype labels totals as "USD eq." until this is agreed.
2. **Roles.** Which roles and permissions does the backend support today? The design assumes Admin, Developer, Finance and Viewer, with Finance never seeing API keys, and payout approval by Admin or Finance.
3. **Test mode backend.** Is Test mode backed by separate test keys and data on the API side? The design assumes full separation.
4. **Design system ownership.** Should Portal follow The Orange Card design system, or have its own neutral identity (for example "Digital Asset Center")? Today it uses The Orange Card wordmark and orange accent on a neutral, Gumloop-inspired system. Who owns the tokens going forward?
5. **Login.** The original login is kept unchanged. Should it move onto the design system later?
6. **Payout threshold.** Is 1,000 per payout the right threshold, and should it be configurable?
7. **Alerts.** The bell and Notifications page are built with sample data. Which events should notify, and should notifications also go by email or push?
8. **Header contrast.** White on orange-600 is below AA for small text. Keep it, darken the orange, or switch to dark text?
9. **Public API paths (round 12).** The live ForumPay guide uses `POST /payments/{requestId}/cancel`, `POST /payments/payouts`, `GET /payments/options` and `GET /payments/quote`; the Portal spec uses `POST /payments/cancel`, `POST /payouts` and `GET /offerings`. Which set is canonical? See `docs/API.md` 15.2.
10. **Offering limits.** The live portal says a key's offering limit only records intent and is not enforced yet. The design shows it as enforced (`403 OFFERING_NOT_ALLOWED`). When will enforcement ship?

## 16. Next steps for research

| Study | Method | Participants | Questions |
| --- | --- | --- | --- |
| **Column filters** | Moderated usability test on the prototype, 5–6 sessions | Operations and support staff | Do people find the header filter button? Do they understand text contains vs options vs ranges? Do chips make active filters clear? How do they combine toolbar and column filters? On phones, do people discover that tables scroll sideways, and are header filters easy to tap? |
| **Payout approval** | Task-based test plus interviews | Finance staff and admins | Is it clear why a payout waits? Do requesters understand they cannot approve their own? Is the confirmation information (destination, network, fee, recipient gets) enough to approve safely? Is 1,000 the right threshold? |
| **Go-live checklist** | Unmoderated test with think-aloud, then a first-click test | Developers new to the platform | Can a developer complete the four steps without help? Is "Request go-live" understood as a review, not an instant switch? What is missing (for example, which test cases the reviewer checks)? |
| **Test mode** | Observation during the above tests | All | Do people always know which mode they are in? Does the strip get noticed? |
| **Overview metrics** | Comprehension test with variations | Operations, finance | Do "32.7%, 16 of 49 payments" and "USD eq." read correctly? Which comparisons do people want? |

Measure: task success, time on task, errors (especially acting in the wrong environment), and confidence ratings. Feed the results back as changes to the prototype and to `docs/API.md` where the backend is affected.
