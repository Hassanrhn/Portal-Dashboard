# Portal API specification

For the backend team. This document lists the REST API that the Portal dashboard needs, so the prototype's sample data (`pages/js/data/*.js`) can be replaced with real calls. It covers the partner API that already exists (`/payments`, `/offerings`, …) and the endpoints that only the dashboard uses (team, settings, sessions, support).

Every example below is taken from the sample data shapes in the prototype. Field names in the examples are the API's names. Where the prototype uses a shorter name (for example `ref` instead of `referenceId`), the mapping is listed in [Replacing the sample data](#16-replacing-the-sample-data).

## Contents

1. [Overview](#1-overview)
2. [Authentication](#2-authentication)
3. [Conventions](#3-conventions)
4. [Lists: pagination, filters and sorting](#4-lists-pagination-filters-and-sorting)
5. [Errors and rate limits](#5-errors-and-rate-limits)
6. [Test and Live environments](#6-test-and-live-environments)
7. [Roles and permissions](#7-roles-and-permissions)
8. [Endpoints by page](#8-endpoints-by-page)
   - [8.1 Current user and auth](#81-current-user-and-auth)
   - [8.2 Overview](#82-overview)
   - [8.3 Payments](#83-payments)
   - [8.4 Refunds](#84-refunds)
   - [8.5 Payouts and balances](#85-payouts-and-balances)
   - [8.6 Cardholders and cards](#86-cardholders-and-cards)
   - [8.7 Card orders](#87-card-orders)
   - [8.8 Issuers](#88-issuers)
   - [8.9 Reports: exports, statements, reconciliation](#89-reports-exports-statements-reconciliation)
   - [8.10 API keys](#810-api-keys)
   - [8.11 Webhooks](#811-webhooks)
   - [8.12 Event logs and request logs](#812-event-logs-and-request-logs)
   - [8.13 Docs: offerings, go-live checklist](#813-docs-offerings-go-live-checklist)
   - [8.14 Team, invites and roles](#814-team-invites-and-roles)
   - [8.15 Settings](#815-settings)
   - [8.16 Support and system status](#816-support-and-system-status)
   - [8.17 Search](#817-search)
   - [8.18 User preferences](#818-user-preferences)
   - [8.19 Notifications](#819-notifications)
   - [8.20 Two-factor and one-time passcodes](#820-two-factor-and-one-time-passcodes)
   - [8.21 Payment links](#821-payment-links)
   - [8.22 Checkout design, widget and on-ramp sessions](#822-checkout-design-widget-and-on-ramp-sessions)
   - [8.23 Partner API paths used in the ForumPay guide](#823-partner-api-paths-used-in-the-forumpay-guide)
9. [Webhook events](#9-webhook-events)
10. [Webhook signatures](#10-webhook-signatures)
11. [Validation rules](#11-validation-rules)
12. [Security requirements](#12-security-requirements)
13. [Audit log](#13-audit-log)
14. [Endpoint summary](#14-endpoint-summary)
15. [Open questions and proposals for sign-off](#15-open-questions-and-proposals-for-sign-off)
16. [Replacing the sample data](#16-replacing-the-sample-data)

---

## 1. Overview

| Item | Value |
| --- | --- |
| Base URL | `https://pay-api.the-block.com` |
| Format | JSON in and out (`Content-Type: application/json`), UTF-8 |
| Money | Decimal strings, for example `"25.00"`. Never JSON numbers |
| Time | ISO 8601 in UTC with a `Z` suffix, for example `"2026-11-27T10:42:00Z"` |
| Partner auth | `X-Api-Key: <keyId>.<secret>` |
| Dashboard auth | Session cookie plus CSRF token |
| Environments | Test and Live, fully separate keys and data |

Paths in this document are relative to the base URL and match the paths the partner API already uses (for example `POST /payments`). If the API adds a version prefix later, it applies to every path here.

There is one API. Most resources (payments, refunds, payouts, cards, reports) accept both kinds of auth. Resources that only make sense for people (team, settings, sessions, support, API key management, webhook management) accept the dashboard session only. Each endpoint below lists which auth it accepts.

## 2. Authentication

### 2.1 Partner server keys

Partners call the API from their servers with:

```http
X-Api-Key: pk_live_8c21d0b94f2a.Xq3…40 characters…
```

- The part before the dot is the key ID (`pk_live_…` or `pk_test_…`). It is not secret and appears in logs and in the dashboard.
- The part after the dot is the secret (40 characters, base62). The API stores only a hash of it (for example Argon2id or HMAC-SHA256 with a server pepper). It is returned once, at creation or rotation, and never again.
- A key has **scopes** (`PAYMENTS`, `CARDS`, `REFUNDS`, `WIDGET`) and optional **allowed offerings**. A request without the scope it needs fails with `403`. Allowed offerings record intent only: the payment routes do not enforce them yet. An **IP allowlist** per key is a proposal (15.2).
- Real key IDs are `pk_<12 hex>` (for example `pk_b5bf4637fd59`). Test and Live keys with `pk_test_` / `pk_live_` prefixes are a proposal (15.2); the prototype uses them.
- Keys never authenticate dashboard-only endpoints.

### 2.2 Dashboard session

People sign in to Portal in the browser. The session is a cookie:

```http
Set-Cookie: portal_session=<opaque>; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=3600
```

- `HttpOnly`, `Secure` and `SameSite=Strict` are required. The prototype never stores tokens in `localStorage`.
- The lifetime follows Settings → Security → Session timeout (15 minutes to 8 hours, default 1 hour). It is an idle timeout, renewed on activity.
- **CSRF:** every state-changing request (`POST`, `PUT`, `PATCH`, `DELETE`) with session auth must send `X-CSRF-Token`. The token comes from `GET /me` (field `csrfToken`) and is bound to the session. The server rejects a missing or wrong token with `403 CSRF_TOKEN_INVALID`. The server should also check `Origin` against the dashboard host.
- **Recent authentication:** some actions need the user to have entered their password or 2FA code in the last 10 minutes: creating, rotating or revoking API keys, rotating a webhook signing secret, changing roles, disabling 2FA, approving payouts and closing the account. If not, the server replies `403 REAUTH_REQUIRED`, and the dashboard asks for the 2FA code and calls `POST /auth/reauth`.
- The dashboard is served from a different origin than the API, so the API sends CORS headers that allow only the dashboard origin, with `Access-Control-Allow-Credentials: true`.

### 2.3 Which auth each endpoint accepts

| Group | Server key | Session |
| --- | --- | --- |
| Payments, payouts (create, read, cancel) | Yes, `PAYMENTS` scope | Yes |
| Refunds | Yes, `REFUNDS` scope (not included in `PAYMENTS`) | Yes |
| Widget (hosted checkout) sessions | Yes, `WIDGET` scope | Yes |
| Payout approval | No | Yes |
| Cardholders, cards, card orders, issuers (read, test connection) | Yes, `CARDS` scope | Yes |
| Exports, statements, settlements | No key scope exists for these (there is no `REPORTS` scope) | Yes |
| Offerings | Yes, any scope | Yes |
| Overview metrics, search, logs, events | No | Yes |
| API keys, webhooks, team, settings, sessions, support, go-live | No | Yes |

### 2.4 Request lifecycle

Every request passes the same checks in the same order. The first check that fails answers, so a client sees one clear error.

```flow
title: Request lifecycle, from arrival to response
(Request arrives) -> Rate limit and CORS check
[Authenticated?]
  |no| (401 INVALID_API_KEY or SESSION_EXPIRED)
  |server key| Scope, offering and IP allowlist
  |session| CSRF token, role permission, recent auth if needed
[Body valid?]
  |no| (400 VALIDATION_ERROR with the field)
  |yes| [Idempotency-Key seen in the last 24 hours?]
    |same body| (Replay the stored response)
    |different body| (409 IDEMPOTENCY_KEY_REUSED)
    |new key| Call the provider: Crossmint, ForumPay or the rail -> [Provider answered?]
      |no| (502 PROVIDER_UNAVAILABLE)
      |yes| Store the response with the key -> (2xx with a Request-Id header)
```

## 3. Conventions

### 3.1 Money

- Amounts are strings with exactly two decimals: `"25.00"`, `"1850.75"`. Parse them with a decimal type, not a float.
- Every amount travels with its `currency` (`USD`, `USDC`, `USDT`, `AED`).
- Amounts in different currencies are never added together unless the field says so. Totals that combine currencies are named `…UsdEquivalent` and come with the conversion rule (see [open questions](#151-open-questions)).

### 3.2 Time

- Timestamps are ISO 8601 UTC strings ending in `Z`.
- Dates without time (export ranges) are `YYYY-MM-DD` and are inclusive on both ends, in UTC.
- Months (statements) are `YYYY-MM`.

### 3.3 IDs

IDs are opaque strings with a type prefix, so a pasted ID tells the dashboard (and ⌘K search) what it is.

| Prefix | Object | Example |
| --- | --- | --- |
| `req_` | Payment (the `requestId`) | `req_8f3a91c2e7` |
| `rf_` | Refund | `rf_3b1c9e0a47` |
| `po_` | Payout | `po_a41f0c2e9b` |
| `ch_` | Cardholder | `ch_5e1a02bc9d44` |
| `card_` | Card | `card_91b0e4d2a7c3` |
| `co_` | Card order | `co_7e20a1b9c4d5` |
| `pk_live_`, `pk_test_` | API key ID | `pk_live_8c21d0b94f2a` |
| `we_` | Webhook endpoint | `we_1a2b3c4d5e6f70` |
| `evt_` | Event | `evt_0c9d8e7f6a5b` |
| `dl_` | Webhook delivery | `dl_4e5f6a7b8c9d` |
| `rq_` | Logged API request | `rq_9a8b7c6d5e4f30` |
| `exp_` | Export | `exp_7d21c0a9f3` |
| `stl_` | Settlement batch | `stl_cm_20261126` |
| `usr_` | Team member | `usr_03` |
| `inv_` | Invite | `inv_01` |
| `ses_` | Signed-in session | `ses_01` |
| `TKT-` | Support ticket | `TKT-2041` |

Partner-supplied references keep their own format: `referenceId` (for example `ORD-10492`) and the payout `reference` (for example `WD-2060`).

`requestId` is created by the partner on `POST /payments`. When a payment is created from the dashboard, the server generates it.

### 3.4 Enumerations

Enumerations are uppercase strings in the API (`PAID`, `PENDING_APPROVAL`). The prototype uses lowercase (`paid`, `pending_approval`) and displays them in sentence case. The dashboard lowercases on read.

| Object | Statuses |
| --- | --- |
| Payment | `PENDING`, `PAID`, `FAILED`, `REJECTED`, `CANCELLED`, `ERROR`, `REFUNDED`, `PARTIALLY_REFUNDED` (refunded ones use the info tone, never the pending amber) |
| Payment method | `FIAT_CARD`, `DIRECT_DEBIT`, `CRYPTO`, `LOCAL`, `POS`, `BANK_TRANSFER` |
| Payment gateway (`gatewayKey`) | `CROSSMINT`, `FORUMPAY`, `BLOCKCHAIN_RAIL`, `MLT`, `SUNPAY` |
| Payment forwarding | `PROVIDER`, `BLOCKCHAIN_RAIL` |
| Next action (`next[].type`) | `REDIRECT`, `FORM_POST`, `DISPLAY_ADDRESS`, `SIGN_MESSAGE`, `SIGN_TRANSACTION`, `VERIFY_IDENTITY`, `NONE` |
| Refund | `PENDING`, `REFUNDED`, `FAILED`, `CANCELLED` (withdrawn, releases the amount), `ERROR` (neither settled nor released; needs a person) |
| Payout (withdrawal) | `DRAFT`, `PENDING_APPROVAL`, `APPROVED`, `SENT`, `PAID`, `FAILED`, `REJECTED` |
| Payment link | `ACTIVE`, `DISABLED` |
| Checkout session | `CREATED`, `PENDING`, `PAID`, `FAILED`, `EXPIRED`, `CANCELLED`, `PAID_LATE` (counted and styled as paid; `EXPIRED` can still move to `PAID_LATE`) |
| On-ramp session | `CREATED`, `PENDING`, `PAID`, `FAILED`, `REJECTED`, `CANCELLED`, `ERROR`, `EXPIRED`, `REFUNDED`, `PARTIALLY_REFUNDED` |
| Cardholder KYC | `PENDING`, `VERIFIED`, `REJECTED` |
| Cardholder | `ACTIVE`, `SUSPENDED` |
| Card | `ACTIVE`, `FROZEN` |
| Card order | `REQUESTED`, `PROCESSING`, `SHIPPED`, `ACTIVE`, `FAILED`, `CANCELLED` |
| Issuer connection | `CONNECTED`, `DISCONNECTED` |
| API key | `ACTIVE`, `REVOKED` |
| Webhook endpoint | `ACTIVE`, `FAILING`, `DISABLED` |
| Webhook delivery | `DELIVERED`, `RETRYING`, `DEAD` |
| Export | `GENERATING`, `READY`, `EXPIRED` |
| Statement | `OPEN` (month to date), `CLOSED` (final) |
| Settlement batch | `MATCHED`, `MISMATCH`, `RESOLVED` |
| Support ticket | `OPEN`, `WAITING` (on the partner), `CLOSED` |

Payment status follows one state machine. Only a `PENDING` payment whose offering's `related` has `CANCEL` can be cancelled (ForumPay's direct crypto payment). A payment can be refunded while `PAID` or `PARTIALLY_REFUNDED`, up to `refundableAmount`, when its offering's `related` has `REFUND`. A new refund starts `PENDING` and does not change the payment's status; the payment moves only when a refund settles. An abandoned payment stays `PENDING`: nothing expires it on our side.

```flow
title: Payment status state machine
(POST /payments) -> PENDING
[What happens next?]
  |customer pays| PAID -> [A refund settles (REFUNDED)?]
    |part of the amount| PARTIALLY_REFUNDED -> |rest refunded| REFUNDED
    |full amount| REFUNDED
  |the payment failed| FAILED
  |the provider refused it| REJECTED
  |the provider answered something we cannot act on| ERROR
  |POST /payments/{requestId}/cancel| CANCELLED
```

### 3.5 Idempotency

Every `POST` that creates or moves money or objects accepts `Idempotency-Key` (a UUID v4 from the client, up to 64 characters).

- The server stores the key with the request hash and response for 24 hours, per environment and per key or user.
- A retry with the same key and the same body returns the original response with `Idempotent-Replayed: true`.
- The same key with a different body returns `409 IDEMPOTENCY_KEY_REUSED`.
- The dashboard sends a new key each time a user confirms an action, and reuses it if it retries after a network error.

`POST /payments` is also idempotent on `requestId`: a second payment with a used `requestId` fails with `409 DUPLICATE_REQUEST_ID`.

### 3.6 Object envelope

Single objects are returned as the object itself, with an `object` field naming the type:

```json
{ "object": "payment", "requestId": "req_8f3a91c2e7", "status": "PAID" }
```

Lists use the envelope in [section 4](#4-lists-pagination-filters-and-sorting).

### 3.7 Expanding related data

Detail endpoints return the related data each drawer shows (timeline, webhooks, cards) inline. List endpoints return the fields the table needs plus the detail fields that are cheap. When a list is too heavy, the dashboard calls the detail endpoint when a drawer opens.

## 4. Lists: pagination, filters and sorting

### 4.1 Cursor pagination

```http
GET /payments?limit=25&starting_after=req_5d4410ee09
```

| Parameter | Meaning |
| --- | --- |
| `limit` | 1 to 100, default 25 |
| `starting_after` | ID of the last item on the previous page |
| `ending_before` | ID of the first item on the current page, to go back |

```json
{
  "object": "list",
  "data": [ { "object": "payment", "requestId": "req_2ab9c3d871" } ],
  "hasMore": true,
  "totalCount": 64,
  "counts": { "all": 64, "paid": 33, "pending": 7, "failed": 9, "refunded": 6 }
}
```

- `totalCount` is the number of items that match the filters. The dashboard shows "1–12 of 64". It may be capped for large lists (`"totalCount": 10000, "totalCountCapped": true`).
- `counts` is returned on lists that have a status segmented control (payments, refunds, payouts, card orders, cardholders, request logs). It counts every status **with all other filters applied**, so the numbers beside each segment are correct.

### 4.2 Filters

Toolbar filters map to plain query parameters. Every list accepts:

| Parameter | Use | Example |
| --- | --- | --- |
| `q` | Free search across the IDs and text columns of that list (contains, case-insensitive, up to 80 characters) | `q=ORD-10489` |
| `status` | One or more statuses, comma-separated | `status=failed,pending` |
| `created_from`, `created_to` | Date range, inclusive | `created_from=2026-10-28&created_to=2026-11-27` |
| `range` | Shortcut for the toolbar date select: `7d`, `30d`, `90d`, `all`. Ignored when `created_from` or `created_to` is sent | `range=30d` |

Each list adds its own named filters (for example `route`, `method`, `issuer`, `kyc`, `type`, `env`), listed with each endpoint.

### 4.3 Column filters

Every table header in the dashboard has a column filter of one of four types. Each maps to flat query parameters named after the field:

| Column type | Parameters | Example |
| --- | --- | --- |
| Text ("Contains") | `<field>_contains` (case-insensitive) | `customer_contains=ava@` |
| Number or money (min and max) | `<field>_min`, `<field>_max` (inclusive, decimal strings) | `amount_min=10.00&amount_max=100.00` |
| Date (from and to, with presets Today, Last 7 days, Last 30 days) | `<field>_from`, `<field>_to` (inclusive; `YYYY-MM-DD` means the whole UTC day, or a full ISO 8601 time) | `created_from=2026-11-01&created_to=2026-11-26` |
| Options (checkboxes) | `<field>` with several values, comma-separated. Repeating the parameter (`currency=USD&currency=USDC`) means the same | `currency=USD,USDC` |

Rules:

- Different filters combine with AND. Values inside one options filter combine with OR.
- Either end of a range may be left out (`amount_min=100` alone means 100 and above). A `_min` greater than its `_max`, or a `_from` after its `_to`, fails with `400 INVALID_FILTER`.
- Values are URL-encoded. A `_contains` value is matched literally; the server escapes `%` and `_` before using it in SQL `LIKE`.
- Money comparisons ignore currency unless `currency` is also filtered. The dashboard shows a hint when the user filters an amount across several currencies.
- Unknown parameters fail with `400 INVALID_FILTER` and name the parameter, so filter bugs are caught early.
- The options checkboxes show a count per value with the other filters applied. Return them in `facets` when the request asks for them (`facets=route,status`): `"facets": { "route": { "Crossmint": 21, "ForumPay": 12 } }`.
- The filterable fields for each list are listed with its endpoint. Earlier drafts of this spec used bracket operators (`amount[gte]`); the flat names above replace them.

### 4.4 Sorting

```http
GET /payments?sort=-created
GET /payments?sort=amount
GET /payments?sort=-amount&status=paid&amount_min=100
```

`sort` takes one field. A leading `-` means descending. Default is `-created` on every list. The dashboard shows a sort arrow on every number and date column (↕ unsorted, ↑ `sort=amount`, ↓ `sort=-amount`; a third click goes back to the default). Sortable fields are listed with each endpoint. Cursor pagination stays stable under any sort (the server adds the ID as a tie-breaker).

## 5. Errors and rate limits

### 5.1 Error envelope

Every error has the same shape:

```json
{
  "error": {
    "status": 422,
    "code": "AMOUNT_BELOW_MINIMUM",
    "message": "The minimum for this offering is 5.00 USDT.",
    "field": "amount",
    "requestId": "rq_9a8b7c6d5e4f30",
    "docUrl": "https://pay-api.the-block.com/docs/errors#AMOUNT_BELOW_MINIMUM"
  }
}
```

- `code` is stable and machine-readable. The dashboard maps it to copy; `message` is a plain-English fallback written for the user, in sentence case.
- `field` is present for validation errors, so the dashboard can place the message under the right input (`Portal.fieldError`). For several invalid fields, `errors` holds a list of `{ field, code, message }`.
- `requestId` here is the `rq_` ID of the logged request, shown in Event logs. It is also sent as the `Request-Id` response header on every response.
- The prototype's API explorer and request log use a shorter shape (`{ "code", "message" }` and `{ "error": { "code": 404, "message" } }`). The envelope above replaces both.

### 5.2 Error codes

| HTTP | Code | When |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | Missing or malformed field |
| 400 | `INVALID_FILTER` | Unknown filter field or operator |
| 401 | `INVALID_API_KEY` | Unknown, revoked or malformed key |
| 401 | `SESSION_EXPIRED` | Session cookie missing or timed out |
| 401 | `RECENT_AUTH_REQUIRED` | The action needs the password or a one-time passcode again (card details, payout approval, key changes) |
| 403 | `MISSING_SCOPE` | Key lacks the scope (for example `CARDS`). The message names the scope |
| 403 | `IP_NOT_ALLOWED` | Caller IP not in the organization's allowlist (a per-key allowlist is a proposal) |
| 403 | `PERMISSION_DENIED` | The user's role does not allow this action |
| 403 | `CSRF_TOKEN_INVALID` | Missing or wrong CSRF token |
| 403 | `REAUTH_REQUIRED` | Action needs recent password or 2FA |
| 403 | `LIVE_NOT_ENABLED` | Live mode not yet approved (go-live pending) |
| 404 | `NOT_FOUND`, `PAYMENT_NOT_FOUND` | Object does not exist in this environment |
| 409 | `DUPLICATE_REQUEST_ID` | `requestId` already used |
| 409 | `PAYMENT_NOT_CANCELLABLE` | Payment is not `PENDING` |
| 409 | `PAYMENT_NOT_REFUNDABLE` | Payment is not `PAID` or already fully refunded |
| 409 | `PAYOUT_NOT_CANCELLABLE` | Payout already broadcast |
| 409 | `SELF_APPROVAL_NOT_ALLOWED` | Approver is the requester |
| 409 | `ENDPOINT_LIMIT_REACHED` | Already 10 webhook endpoints on the account (the live API answers "You already hold 10.") |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Same key, different body |
| 409 | `CARD_NOT_ACTIVE` | Card is cancelled or not yet active |
| 422 | `AMOUNT_BELOW_MINIMUM` | Below the offering or payout minimum |
| 422 | `INSUFFICIENT_BALANCE` | Payout larger than the balance |
| 422 | `REFUND_EXCEEDS_PAYMENT` | Refund larger than the refundable amount |
| 422 | `OFFERING_UNAVAILABLE` | Offering not enabled for this partner, or wrong action |
| 422 | `CARDHOLDER_NOT_VERIFIED` | Card order for a cardholder without verified KYC |
| 422 | `INVALID_ADDRESS` | Wallet address does not match the network |
| 422 | `INVALID_CODE` | Wrong or expired one-time passcode (TOTP verify, support code) |
| 429 | `RATE_LIMITED` | See below |
| 429 | `QUOTA_EXCEEDED` | Monthly API request quota used up (`GET /me/usage`) |
| 500 | `INTERNAL_ERROR` | Unexpected server error |
| 502 | `PROVIDER_UNAVAILABLE` | Crossmint, ForumPay, rail or issuer did not answer |
| 503 | `SERVICE_UNAVAILABLE` | Maintenance or overload |

### 5.3 Rate limits

| Caller | Limit (proposal) |
| --- | --- |
| Server key, Live | 100 requests per second per key, burst 200 |
| Server key, Test | 25 requests per second per key |
| Dashboard session | 20 requests per second per user |
| Sign-in, 2FA, password reset | 5 attempts per 15 minutes per account and per IP |
| Exports | 5 export jobs at a time per organization |

Every response carries `RateLimit-Limit`, `RateLimit-Remaining` and `RateLimit-Reset` (seconds). A `429` adds `Retry-After`. The sidebar meter "API requests 18.6k of 20.0k" reads the monthly quota from `GET /me/usage`. The meter is green under 75%, orange from 75% and red from 90%. The response returns `used` and `limit` as integers plus an optional `level`; see [8.1](#81-current-user-and-auth) for the thresholds.

## 6. Test and Live environments

The dashboard has a Test mode switch in the app bar ("Test" on phones). Test and Live are separate on the server, not just a flag on records:

- **Separate keys:** `pk_test_…` keys only reach Test data; `pk_live_…` keys only reach Live data.
- **Separate data:** payments, refunds, payouts, cardholders, cards, orders, webhooks, events, logs, exports and balances exist per environment. An ID from one environment returns `404` in the other.
- **Separate webhook endpoints and signing secrets.**
- **Shared:** organization, team, roles, settings, sessions and support tickets.
- **Dashboard requests** state the environment in a header: `Portal-Environment: test` or `live`. It is required on every environment-scoped endpoint. A missing header fails with `400`, so the dashboard can never silently act on Live.
- Test mode never moves real money and never calls real providers or issuers. Providers are simulated, including failure cases (declined card, expired crypto payment, issuer timeout).
- Before go-live is approved, Live requests return `403 LIVE_NOT_ENABLED`.
- Exports can include Test data only when asked (`includeTest: true`) and mark those rows.

## 7. Roles and permissions

Portal has four roles. The matrix below is the one shown on the Team page; the permission keys are what the server checks.

| Area | Admin | Developer | Finance | Viewer |
| --- | --- | --- | --- | --- |
| Payments (create, cancel) | Yes | Yes | Yes | Read only |
| Refunds | Yes | Read only | Yes | Read only |
| Payouts (create, approve, reject, cancel) | Yes | Read only | Yes | Read only |
| Cards (cardholders, cards, orders, issuers) | Yes | Yes | Read only | Read only |
| API keys | Yes | Yes | No access | No access |
| Webhooks | Yes | Yes | No access | No access |
| Event and request logs | Yes | Yes | No access | No access |
| Reports (exports, statements, reconciliation) | Yes | Yes | Yes | Yes (read and download) |
| Team, settings, go-live | Yes | No | No | No |
| Support tickets | Yes | Yes | Yes | Yes |

Role descriptions from the Team page:

- **Admin:** everything, including team, security and go-live.
- **Developer:** API keys, webhooks, docs and test payments.
- **Finance:** payments, refunds, payout approval and reports. Never sees API keys.
- **Viewer:** read-only access to payments, cards and reports.

Permission keys:

| Permission | Admin | Developer | Finance | Viewer |
| --- | --- | --- | --- | --- |
| `payments:read` | ✓ | ✓ | ✓ | ✓ |
| `payments:write` | ✓ | ✓ | ✓ | |
| `refunds:write` | ✓ | | ✓ | |
| `payouts:read` | ✓ | ✓ | ✓ | ✓ |
| `payouts:write` | ✓ | | ✓ | |
| `payouts:approve` | ✓ | | ✓ | |
| `cards:read` | ✓ | ✓ | ✓ | ✓ |
| `cards:write` | ✓ | ✓ | | |
| `cards:reveal` (full card number, expiry and CVV) | ✓ | | | |
| `reports:read` | ✓ | ✓ | ✓ | ✓ |
| `reports:write` (create, delete exports, resolve batches) | ✓ | ✓ | ✓ | |
| `keys:manage` | ✓ | ✓ | | |
| `webhooks:manage` | ✓ | ✓ | | |
| `logs:read` | ✓ | ✓ | | |
| `team:manage` | ✓ | | | |
| `settings:manage` | ✓ | | | |
| `golive:request` | ✓ | | | |
| `support:write` | ✓ | ✓ | ✓ | ✓ |

Rules the server enforces:

- Finance never receives API key data: `GET /api-keys` returns `403`, and key names in logs are replaced with "API key" for roles without `logs:read`.
- A user cannot approve a payout they requested (`409 SELF_APPROVAL_NOT_ALLOWED`).
- A user cannot change their own role or remove themselves. There must always be at least one Admin.
- `GET /me` returns the user's permissions, so the dashboard can hide or disable actions. Hiding is a convenience; the server is the gate.
- Server keys are not users. Their scopes map as: `PAYMENTS` → `payments:*`, `payouts:read`, `payouts:write` (not approve); `REFUNDS` → `refunds:write`; `CARDS` → `cards:*`; `WIDGET` → opening widget sessions.

Whether the backend supports these four roles today is an [open question](#151-open-questions).

---

## 8. Endpoints by page

Each endpoint lists method and path, auth, permission and examples. "Session" means dashboard session only. "Key + session" means both are accepted. All environment-scoped endpoints need `Portal-Environment` with session auth.

### 8.1 Current user and auth

Pages: sign in (`login.html`), every page's sidebar (user, usage meter, sign out), Settings → Security.

#### `POST /auth/sign-in`

Session not needed. Rate-limited.

```json
{ "email": "pocket@pocket.com", "password": "…" }
```

Responses:

- `200` with `{ "twoFactorRequired": true, "challengeId": "chl_6b2f…" }` when 2FA is on (always, once the organization requires it).
- `200` with the user (as `GET /me`) and a `Set-Cookie` when 2FA is off.
- `401 INVALID_CREDENTIALS` with the same message whether the email exists or not.

#### `POST /auth/two-factor`

```json
{ "challengeId": "chl_6b2f…", "code": "492817" }
```

`200` sets the session cookie and returns the user. Five wrong codes end the challenge.

#### `GET /auth/oauth/{provider}/start` and `GET /auth/oauth/{provider}/callback`

`provider` is `google` or `github` (the sign-in page has both buttons). Standard OAuth 2.0 authorization code flow with PKCE and `state`. The callback links to an existing member by verified email only; it never creates an organization member on its own. 2FA still applies after OAuth.

#### `POST /auth/reauth`

Session. Body `{ "code": "492817" }` or `{ "password": "…" }`. Marks the session as recently authenticated for 10 minutes.

#### `POST /auth/sign-out`

Session. Ends the current session and clears the cookie. Returns `204`.

#### `POST /auth/password-reset` and `POST /auth/password-reset/confirm`

No session. The first always returns `202` (no account enumeration). The second takes `{ "token", "password" }`.

#### `POST /invites/{token}/accept`

No session. Body `{ "name", "password" }`. Creates the member with the invited role and starts 2FA setup if the organization requires it.

#### `GET /me`

Session.

```json
{
  "object": "user",
  "id": "usr_01",
  "name": "Pocket Admin",
  "email": "pocket@pocket.com",
  "role": "Admin",
  "permissions": ["payments:read", "payments:write", "refunds:write", "payouts:approve", "keys:manage", "team:manage", "settings:manage", "golive:request"],
  "twoFactor": true,
  "organization": { "id": "org_7c1e", "displayName": "The Orange Card", "liveEnabled": true },
  "csrfToken": "c1f0a6…",
  "sessionExpiresAt": "2026-11-27T12:58:00Z"
}
```

#### `GET /me/usage`

Session. Monthly API quota. The sidebar meter was removed in round 13; the endpoint is kept for a later usage view.

```json
{ "period": "2026-11", "resetsAt": "2026-12-01T00:00:00Z", "apiRequests": { "used": 18600, "limit": 20000, "level": "danger" } }
```

Usage thresholds:

| `level` | Share of `limit` used | Meter colour |
| --- | --- | --- |
| `ok` | Under 75% | Green |
| `warning` | 75% to under 90% | Orange |
| `danger` | 90% and above | Red |

- `level` is optional; the dashboard computes the same thresholds from `used` and `limit` if it is missing. Sending it keeps the thresholds in one place (proposal).
- Crossing 75% and 90% creates a notification (`usage.threshold`, section 8.19) once per period. At 100% requests fail with `429 QUOTA_EXCEEDED`.

### 8.2 Overview

Page: `overview.html`. Data file: `pages/js/overview-data.js`. Permission: `payments:read`. Session.

The range control has `7d`, `30d` and `90d`; the dashboard turns it into `startDate` and `endDate`.

#### `GET /dashboard/analytics/kpis?startDate=…&endDate=…&gatewayKey=…`

The real endpoint (session). All three filters are optional; `gatewayKey` is one of `CROSSMINT`, `FORUMPAY`, `BLOCKCHAIN_RAIL`, `MLT`, `SUNPAY`.

```json
{
  "kpis": { "grossVolume": "344.280000000000000000", "totalTransactions": 70, "successfulTransactions": 19, "successRate": "55.88" },
  "breakdowns": {
    "byGateway": [ { "name": "BLOCKCHAIN_RAIL", "value": 15 } ],
    "byMethod": [ { "name": "CRYPTO", "value": 18 } ],
    "byCurrency": [ { "name": "USD", "value": 55 } ],
    "failureReasons": [ { "name": "PROVIDER_REFUSED", "value": 2 } ]
  }
}
```

- `successRate` is its own figure, as the backend computes it. It is not `successfulTransactions ÷ totalTransactions` (19 of 70 is 27%, the sample says 55.88), so the KPI never shows "X of Y" next to it. The Successful payments KPI shows "Out of {totalTransactions} total".
- `byGateway`, `byMethod` and `byCurrency` are **counts of payments**, not volume. The cards are titled "Payments by route" and "Payments by currency" and show counts; route names are display labels of `gatewayKey`.
- `failureReasons` is the only place failure codes exist, and only in aggregate. There is no per-payment failure text.

#### Proposals (not in the API)

- **Daily series** for the scrubbable volume chart: `GET /metrics/volume?startDate=…&endDate=…&interval=day` → `{ "currency": "USD", "points": [{ "date": "2026-10-29", "value": "8.41" }] }`, points summing to `grossVolume`.
- **Period deltas** (the arrows under each KPI): the dashboard can call the KPI endpoint twice (this period and the previous one of the same length) or the backend can return `previous` alongside `kpis`.
- **Gross volume currency**: `grossVolume` mixes currencies today; the conversion rule (USD equivalent) must be stated by the backend.

#### Recent payments

Uses `GET /dashboard/payments?limit=7` (section 8.3) with the status filter from the card's segmented control (Failed covers `FAILED`, `REJECTED` and `ERROR`).

#### Cardholder cards panel

Beside the volume chart. Script: `pages/js/overview-cards.js`; sample data: `pages/js/data/cards.js`. Lets support find a cardholder, copy a card number, freeze a card or check a card without leaving Overview. It needs `cards:read` (the panel is hidden without it); Freeze needs `cards:write`; the eye, Copy and the card back need `cards:reveal`.

| Action in the panel | Call |
| --- | --- |
| Load the panel (one card per cardholder, newest cardholder first) | `GET /cards/cardholders?hasCard=true&expand=primaryCard&limit=50&sort=-created` |
| Search (name, email or last 4 digits, debounced 200 ms) | `GET /cards/cardholders?hasCard=true&expand=primaryCard&q=…&limit=5` |
| ← → past the loaded page | Next page with the cursor (section 4.1) |
| Eye, Copy, click the card to flip | `POST /cards/{cardId}/details` (section 8.6). Called on each action, never prefetched |
| Freeze / Unfreeze | `POST /cards/{cardId}/freeze`, `/unfreeze` (section 8.6). Freeze asks for confirmation first |

`expand=primaryCard` adds the cardholder's most recently activated card (the card object, `last4` only) as `primaryCard`. Cardholders without a card are left out by `hasCard=true`. The panel shows "n of N" from `counts.total`.

### 8.3 Payments

Page: `transactions.html`, the payment drawer, the "+" New payment button in the app bar (`pages/js/create-payment.js`), Overview recent payments. Data file: `pages/js/data/payments.js`.

#### Payment object

What `GET /dashboard/payments/{requestId}` (session) and `GET /payments/{requestId}` (key) return:

```json
{
  "requestId": "ORDER-3001",
  "referenceId": "INV-3001",
  "offeringId": "FORUMPAY.PAYMENT_API.START_PAYMENT.PAYIN",
  "gatewayKey": "FORUMPAY",
  "method": "CRYPTO",
  "amount": "25.00",
  "currency": "USD",
  "chain": null,
  "forwarding": "PROVIDER",
  "status": "PENDING",
  "checkoutReturnUrl": null,
  "createdAt": "2026-10-02T14:59:38.681Z",
  "completedAt": null,
  "next": [ { "type": "DISPLAY_ADDRESS", "address": "0x5b65a9688a0196f5e575c549a35dbecac83d8541", "chain": "POLYGON", "chainName": "Polygon", "amount": "25.05" } ]
}
```

| Field | Notes |
| --- | --- |
| `gatewayKey` | `CROSSMINT`, `FORUMPAY`, `BLOCKCHAIN_RAIL`, `MLT`, `SUNPAY`. The dashboard shows a label (Crossmint, ForumPay, Blockchain rail, MLT, SunPay) and calls it "Route" |
| `method` | `FIAT_CARD`, `DIRECT_DEBIT`, `CRYPTO`, `LOCAL`, `POS`, `BANK_TRANSFER` (labels Card, Direct debit, Crypto, Local payment, Point of sale, Bank transfer) |
| `chain` | The network of a crypto payment, or `null` |
| `forwarding` | `PROVIDER` (money stays at the provider) or `BLOCKCHAIN_RAIL` (paid out to the partner's own address on the rail) |
| `status` | `PENDING`, `PAID`, `FAILED`, `REJECTED`, `CANCELLED`, `ERROR`, `REFUNDED`, `PARTIALLY_REFUNDED` |
| `completedAt` | When the status became final; `null` while pending |
| `next[]` | Only on a `PENDING` payment whose provider can say: what to do now, in preference order. `type` is `REDIRECT` (send the browser to `url`; never in an iframe), `FORM_POST`, `DISPLAY_ADDRESS` (show `address`, the exact `amount` with the network fee included, and `chainName`), `SIGN_MESSAGE`, `SIGN_TRANSACTION`, `VERIFY_IDENTITY` or `NONE`. Only `next[].expiresIn` exists; there is no `expiresAt`, no `nextAction` and no `paymentLink` |

- An abandoned payment stays `PENDING`; nothing expires it on our side. The drawer never says "Expires in …".
- The drawer's Details show request ID, reference, offering, route (`gatewayKey`), method, chain, forwarding, created and completed. Pending payments also show "Next step for the customer" from `next[0]`; a `DISPLAY_ADDRESS` adds the warning "Send only USDT on {chainName} to this address. Any other token or network will be lost."
- The blockchain rail's own offering id is not published in the handoff; the prototype shows those rows without one.

**Proposal, needs backend.** The drawer and the CSV also show these, which the API does **not** return today: `fee` and `net` (Amounts section), `customer.email` (sent as `providerParams.customerEmail` but not read back), `providerReference`, the per-payment `timeline[]` and the `webhooks[]` deliveries list (delivery status `PENDING`, `DELIVERED` or `DEAD_LETTER`). There is **no per-payment failure reason**: failure codes exist only in aggregate (`breakdowns.failureReasons` of the KPI endpoint), so the drawer shows no "Why it failed" text. An `ERROR` payment shows "This payment needs a person: ask support".

#### `GET /dashboard/payments?page=1&limit=20`

Session. Returns `{ items: [...], page, limit, total }`; each item has `requestId`, `referenceId`, `gatewayKey`, `method`, `amount`, `currency`, `chain`, `forwarding`, `status`, `createdAt`. With a key, `GET /payments` lists the latest 100, newest first, with no paging.

The UI filters below are applied in the dashboard; server-side filtering is a proposal.

| Filter | Values |
| --- | --- |
| `q` | Contains on `requestId`, `referenceId`, customer email, provider reference |
| Status tabs | All, Paid, Pending, Failed (`FAILED`, `REJECTED`, `ERROR`), Cancelled, Refunded (`REFUNDED`, `PARTIALLY_REFUNDED`) |
| Route | `gatewayKey`: `CROSSMINT`, `FORUMPAY`, `BLOCKCHAIN_RAIL`, `SUNPAY`, `MLT` |
| Method | All six `method` values |
| Range | 7, 30 (default), 90 days, all |

#### Payment options: `GET /payments/options?action=PAYIN`

Key. The offerings the partner may use; cache for minutes. Each row has `id`, `gateway`, `method`, `label`, `assets` (currencies with `min`/`max`), `clientAction`, `fields` (what goes in `providerParams`), `forwardable` and `related` (other actions on the same product: `QUERY`, `REFUND`, `CANCEL`; an absent key means the provider does not offer it). `action=REFUND` and `action=CANCEL` list refundable and cancellable products.

| Offering | Customer pays | Invoice currency, minimum | `next[0].type` | Cancel |
| --- | --- | --- | --- | --- |
| `CROSSMINT.ONRAMP.EXTERNAL_WALLET.PAYIN` | Card, on a hosted page | USD only | `REDIRECT` | No |
| `FORUMPAY.PAYMENT_LINK.CRYPTOCURRENCY.PAYIN` | Crypto of their choice, on ForumPay's page | USD or EUR, min 1.00 | `REDIRECT` | No |
| `FORUMPAY.PAYMENT_LINK.FIAT_CURRENCY.PAYIN` | Card, on ForumPay's page | USD or EUR, min 15.00 | `REDIRECT` | No |
| `FORUMPAY.PAYMENT_API.START_PAYMENT.PAYIN` | USDT on the network the partner picks | USD or EUR, min 5.00 | `DISPLAY_ADDRESS` | Yes, while unpaid |
| `SUNPAY.CARD_ACQUIRING.NON_KYC_CHECKOUT.PAYIN` | Card | AED in the samples | `REDIRECT` | No; refundable (`related.REFUND` = `SUNPAY.CARD_ACQUIRING.NON_KYC_CHECKOUT.REFUND`) |

For ForumPay the customer always pays USDT; the invoice is in USD or EUR.

#### Create payment flow (dashboard)

The app bar's "+" opens a Create payment pop-up on every page (a bottom sheet on phones):

| Step | What the user sees | API |
| --- | --- | --- |
| 1. Details | Offering cards (label, provider, currencies, minimum), amount, currency (only those the offering accepts), request ID (prefilled, editable), optional reference, and per offering: network + customer IP (direct crypto), customer email (Crossmint), where the money goes (forwarding) | `GET /payments/options` fills the cards |
| 2. Review | The summary and the exact `POST /payments` body | None |
| 3. Created | Request ID, status Pending, and `next[0]`: for `REDIRECT` the URL to send the customer to (full page or new tab, never an iframe); for `DISPLAY_ADDRESS` the address, the exact amount to send (network fee included), the network and "Send only USDT on {network} to this address. Any other token or network will be lost." | `POST /payments` |

#### `POST /payments`

Key (scope `PAYMENTS`).

```json
{
  "offeringId": "FORUMPAY.PAYMENT_API.START_PAYMENT.PAYIN",
  "requestId": "ORDER-3001",
  "referenceId": "INV-3001",
  "amount": "25.00",
  "currency": "USD",
  "providerParams": { "paymentType": "USDT_POLYGON", "clientIp": "203.0.113.42" }
}
```

| Field | Rule |
| --- | --- |
| `offeringId` | Required, from `GET /payments/options` |
| `requestId` | Required, partner-generated, unique; the handle the payment is read by |
| `referenceId` | Optional, the partner's order or invoice number |
| `amount` | Required decimal string: at most 20 integer digits and 18 decimals, at or above the offering's minimum |
| `currency` | Required, one the offering accepts |
| `chain` | Required for crypto offerings that take a chain; ForumPay's direct payment takes the network as `providerParams.paymentType` (`USDT_TRC20`, `USDT`, `USDT_POLYGON`) |
| `providerParams` | Offering-specific, listed in the option's `fields` (for example `customerEmail`; ForumPay direct crypto needs `paymentType` and `clientIp`; ForumPay links take optional `redirectUrl`, `cancelUrl`). Unknown keys are rejected |
| `forwarding` | Optional `PROVIDER` (default) or `BLOCKCHAIN_RAIL` (only on a `forwardable` offering, in USD) |

There is no top-level `description` or `customer`. Response `201`: the payment with `status: "PENDING"` and `next[]`. Errors: `409` the `requestId` is taken (read it, never retry under a new one), `422` the provider refused (the payment is `FAILED`), `400` invalid (the message names the field). On a timeout or `5xx` the payment may exist: read it by `requestId` before sending again.

#### `POST /payments/{requestId}/cancel`

Key (scope `PAYMENTS`). No body. Only for an offering whose `related` has `CANCEL` (ForumPay's direct crypto payment), while `PENDING`. The drawer shows Cancel payment only then.

| Answer | Meaning |
| --- | --- |
| `200` `CANCELLED` | Cancelled; calling again answers the same |
| `409` | No longer `PENDING`, or money has already arrived |
| `501` | This product cannot be cancelled |
| `503` | The provider did not answer; try again |

Payment links cannot be cancelled, nor can withdrawals.

#### Refund a payment

See [8.4](#84-refunds). The drawer's Refund button appears while the payment is `PAID` or `PARTIALLY_REFUNDED` with something still refundable.

#### Export CSV

The toolbar's Export CSV exports the filtered rows. Columns: `request_id, reference_id, status, amount, currency, fee, gateway_key, offering_id, method, chain, forwarding, created_at, completed_at` (`fee` is a proposal, see above).

### 8.4 Refunds

Page: `refunds.html`, plus the Refund action on a payment. Data file: `pages/js/data/refunds.js`. Scope `REFUNDS`.

#### Refund object

`GET /payments/{requestId}/refunds` returns `{ payment, refunds: [...] }`:

```json
{
  "payment": {
    "requestId": "tap-1", "referenceId": "REF-1", "status": "PARTIALLY_REFUNDED", "amount": "150.00", "currency": "AED",
    "refundedAmount": "40.00", "refundPendingAmount": "0.00", "refundableAmount": "110.00"
  },
  "refunds": [
    { "requestId": "rf-1", "referenceId": "CN-2026-0031", "amount": "40.00", "currency": "AED", "status": "REFUNDED", "createdAt": "2026-11-26T09:00:00Z", "completedAt": "2026-11-26T10:35:00Z" }
  ]
}
```

- `refunds[].requestId` is the partner's own key for the refund (unique per payment) and the handle it is addressed by. `referenceId` is optional, typically a credit note number.
- `status`: `PENDING` (covers the provider's in-flight states), `REFUNDED`, `FAILED`, `CANCELLED` (withdrawn rather than declined; releases the amount like `FAILED`), `ERROR` (the provider said something we cannot act on; neither settled nor released, needs a person).
- `refundedAmount` = settled refunds; `refundPendingAmount` = requested and unresolved; `refundableAmount` = what a further refund may claim, already net of refunds in flight.

**Proposal, needs backend:** a portal-wide list for the Refunds page (`GET /refunds` with `q`, status and date filters, plus a 30-day summary for the KPI strip), and `reason`, `requestedBy` on each refund. Today refunds are read per payment.

#### `POST /payments/{requestId}/refunds`

Key (scope `REFUNDS`).

```json
{
  "offeringId": "SUNPAY.CARD_ACQUIRING.NON_KYC_CHECKOUT.REFUND",
  "requestId": "rf-1",
  "referenceId": "CN-2026-0031",
  "amount": "40.00",
  "providerParams": { "refundReason": "Customer returned item" }
}
```

| Field | Rule |
| --- | --- |
| `offeringId` | Required: the **refund** offering, from the payment option's `related.REFUND`. Must belong to the product that took the payment |
| `requestId` | Required idempotency key, unique per payment. The same `requestId` with the same amount replays the original refund (`replayed: true`); a different amount is `409` |
| `referenceId` | Optional, a credit note number. The forms call it "Credit note / reference (optional)" |
| `amount` | Required decimal string, more than 0 and at most `refundableAmount`, at the currency's scale (2 places for AED) |
| `providerParams` | Optional, as `GET /payments/options?action=REFUND` publishes. `refundReason` is free text; there are no fixed reason codes |

Response `201`: `{ action: "REFUND", replayed, payment: { …, refundedAmount, refundPendingAmount, refundableAmount } }` plus the refund, status `PENDING`.

- A payment can be refunded only while `PAID` or `PARTIALLY_REFUNDED`, and only if its product has `related.REFUND`. Both forms cap the amount at `refundableAmount` and offer "Everything refundable" or "Part of it".
- A new refund starts `PENDING` and does **not** change the payment's status. The payment becomes `PARTIALLY_REFUNDED` or `REFUNDED` only once a refund settles.
- The Refunds page's status tabs: All, Pending, Refunded, Not refunded (`FAILED`, `CANCELLED`, `ERROR`).

### 8.5 Payouts and balances

Page: `payouts.html`. Data file: `pages/js/data/payouts.js`. Payouts are USDT withdrawals to a crypto address through `FORUMPAY.WALLET_API.START_PAYOUT.PAYOUT`.

#### `POST /payments/payouts`

Key.

```json
{
  "offeringId": "FORUMPAY.WALLET_API.START_PAYOUT.PAYOUT",
  "requestId": "WD-7001",
  "referenceId": "PAYROLL-7001",
  "amount": "50.000000",
  "currency": "USDT",
  "chain": "POLYGON",
  "providerParams": { "destinationAddress": "0xd05726cC4830827D54DfC826f458184865858541" }
}
```

| Field | Rule |
| --- | --- |
| `currency` | `USDT` only |
| `chain` | `TRON`, `ETHEREUM` or `POLYGON` (not the `USDT_…` names a deposit uses) |
| `amount` | Decimal string, at most 6 decimal places, at most what is available |
| `destinationAddress` | An address on that network; checked for format only. A mistyped address that looks valid receives the money and it cannot be recovered |

The answer is `201`, `status: "PENDING"`, `next: [{ "type": "NONE" }]`. A withdrawal is `PAID` only once confirmed on-chain. On a timeout the money may have gone: read it by `requestId`, never send it again under a new one. `422 … refused` means the provider declined and nothing was sent; the amount is available again.

**Withdrawals cannot be undone. There is no cancel.** The dashboard has no Cancel payout action and no cancel endpoint.

#### Available to withdraw

One figure: **available = `PAID` deposits − refunds − withdrawals so far**.

- USD and USDT deposits count together, one to one. EUR deposits do not fund a USDT withdrawal.
- A pending withdrawal already counts as spent; a `FAILED` (or rejected) one gives its amount back.
- Over it: `400 Payout of … exceeds what this partner can pay out: … available (deposits less payouts, in USD and USDT)`.
- **The network fee comes out of the amount**: the recipient receives a little less than `amount`. No fixed fee is published, so the form shows none; the drawer shows the fee only once a payout has been sent (proposal: return it on the payout).

**Proposal, needs backend:** an endpoint that returns this figure and its parts (`paidDeposits`, `refunds`, `withdrawals`, `available`) for the KPI strip, and a list of payouts for the table.

#### Approval workflow (Portal)

Portal adds an approval step before the API call. Statuses follow `PayoutStatus`:

```flow
title: Payout approval over 1,000.00
(New payout) -> Amount counted as spent
[Amount over 1,000.00?]
  |no| APPROVED
  |yes| PENDING_APPROVAL -> [A different Admin or Finance member, with recent 2FA]
    |approves| @APPROVED
    |rejects| REJECTED, nothing sent
    |requester tries| 409 SELF_APPROVAL_NOT_ALLOWED
[After approval]
  |POST /payments/payouts| SENT -> |confirmed on-chain| (PAID)
  |provider refused (422)| FAILED, amount available again
```

- `DRAFT` exists in the enum; the dashboard does not create drafts.
- The threshold is `1000.00` USDT. The requester cannot approve their own payout; approval needs recent authentication. Server keys can never approve.
- Status tabs: All, Pending approval, In progress (`APPROVED`, `SENT`), Paid, Failed, Rejected.

#### Payout object (as the dashboard shows it)

```json
{
  "requestId": "WD-2060",
  "referenceId": "WD-2060",
  "offeringId": "FORUMPAY.WALLET_API.START_PAYOUT.PAYOUT",
  "status": "PENDING_APPROVAL",
  "amount": "2400.000000",
  "currency": "USDT",
  "chain": "TRON",
  "destinationAddress": "TQn9Y2khEsLJW1ChVWFMSMeRDow5KcbLSE",
  "requestedBy": "finance@theorangecard.com",
  "approvedBy": null,
  "approvedAt": null,
  "sentAt": null,
  "confirmedAt": null,
  "txHash": null,
  "networkFee": null,
  "createdAt": "2026-11-27T09:12:00Z"
}
```

`requestedBy`, `approvedBy`, `approvedAt`, `sentAt`, `txHash` and `networkFee` are proposals; the approval routes (`POST /payouts/{id}/approve`, `/reject`) are Portal proposals too.

### 8.6 Cardholders and cards

Page: `cardholders.html` (and the Overview card panel). Data file: `pages/js/data/cards.js`. Every `/cards` call uses the partner API key (`X-Api-Key: <keyId>.<secret>`) with scope `CARDS`. The scope is all or nothing: one key reaches every issuer. `providerKey` is `AXYS`, `HYPERCARD`, `INTERLACE` (merchant of record) or `INTERLACE_GATEWAY`; a variant not enabled for the partner answers `400 Card provider "INTERLACE_GATEWAY" is not enabled`.

#### Cardholder object

```json
{
  "publicId": "ch_5e1a02bc9d44",
  "firstName": "Ava",
  "lastName": "Haddad",
  "email": "ava.haddad@example.com",
  "phone": "+9714125530",
  "dateOfBirth": "1994-03-18",
  "identityProvenance": { "nationality": "AE", "placeOfBirth": "ARE", "gender": 1, "countryCallingCode": "AE", "cellNumber": "4125530" },
  "residentialAddress": { "line1": "12 Marina Walk", "line2": null, "city": "Dubai", "state": "Dubai", "postalCode": "00000", "country": "AE" },
  "enrolments": [
    { "providerKey": "AXYS", "status": "APPROVED", "reasonCode": null, "message": null, "createdAt": "2026-11-25T03:10:00Z" },
    { "providerKey": "INTERLACE", "status": "ERROR", "reasonCode": "DOCUMENT_UNREADABLE", "message": "The back of the identity document could not be read.", "createdAt": "2026-11-25T03:11:00Z" }
  ],
  "createdAt": "2026-11-25T03:10:00Z"
}
```

- `gender`: `0` male, `1` female, `2` unspecified.
- There is no cardholder-level suspend and no separate cardholder status in the dashboard: what matters is the enrolment with each provider (the backend's own `CardholderStatus` has the same nine values).
- Enrolment `status` and what the dashboard says (Interlace wording; the issuer's name is filled in):

| Status | Label | Tab | Message |
| --- | --- | --- | --- |
| `DRAFT` | Draft | In review | The application was saved but not yet sent to the issuer. |
| `PENDING` | Pending | In review | The application is being passed to the issuer. |
| `UNDER_REVIEW` | Under review | In review | The issuer and the issuing bank are checking the person and their documents. Nothing is needed from you. |
| `APPROVED` | Approved | Approved | You can issue a card. |
| `COMPLIANCE_DECLINE` | Declined | Declined | Cannot be changed from here; the profile cannot be edited. Contact support. |
| `ADMIN_DECLINE` | Declined by our team | Declined | Contact support. |
| `ERROR` | Needs another try | Declined | No decision was reached (identity check refused, document unreadable). Send the documents again. |
| `SUSPENDED` | Suspended | Suspended | Cards cannot be issued. Contact support. |
| `OFFBOARDED` | Offboarded | Suspended | This person has been offboarded. |
| (none) | Not enrolled | — | Offer "Enroll for <issuer>". |

Only `ERROR` allows sending the documents again; `COMPLIANCE_DECLINE` cannot be corrected. The dashboard keeps re-reading a cardholder while the status is `DRAFT`, `PENDING` or `UNDER_REVIEW`. "Initiate KYC simulation" on a `DRAFT` is a development-only control.

The dashboard shows an avatar per cardholder. The prototype uses sample SVGs in `pages/assets/avatars/` named after the ID. With the API, add an optional `avatarUrl` (a same-origin or allowed `img-src` URL, never user-supplied markup); when it is null the dashboard shows the initials.

#### Card object

```json
{
  "publicId": "9d1e4b7a-0c2f-4a8e-b3d6-71f0e2a9c5b4",
  "cardholderPublicId": "ch_5e1a02bc9d44",
  "providerKey": "AXYS",
  "type": "VIRTUAL",
  "currencyCode": "USD",
  "last4": "4821",
  "status": "ACTIVE",
  "activationStatus": null,
  "product": { "publicId": "cp_axys_vv_usd", "name": "Visa Virtual USD" },
  "lastOperation": { "type": "BLOCK", "status": "SUBMITTED", "requestedAt": "2026-11-27T12:00:00Z" }
}
```

- `status`: `NOT_ACTIVATED` ("Being prepared"; Axys/HyperCard show "Activation pending" while `activationStatus` is `PENDING`), `ACTIVE`, `ON_HOLD` (shown as "Frozen"), `CLOSED`. There is no spending limit field.
- Card numbers, CVV and expiry are never part of the card object. Only `last4`.

#### Endpoints

| Call | Use |
| --- | --- |
| `GET /cards/cardholders` | The list. Tabs (All, Approved, In review, Declined, Suspended) are grouped client-side from each person's enrolment with their issuer. |
| `GET /cards/cardholders/{publicId}` | The drawer. Orders come from `GET /cards/orders?cardholderPublicId=`. |
| `POST /cards/cardholders` | Add cardholder: profile, identity provenance, residential address. |
| `POST /cards/cardholders/{publicId}/enrolments` | `{ providerKey, identityDocument }`. Interlace needs `identityDocument`: `type` `PASSPORT` \| `NATIONAL_ID` \| `DRIVING_LICENCE`, `number`, `issueDate`, `expiryDate`, `frontImage`, `backImage` (every type but `PASSPORT`), `selfieImage` (JPEG or PNG, raw base64). Forwarded and never stored, so it is sent again on every attempt. |
| `PUT /cards/cardholders/{publicId}/profile` | "Correct a draft profile": only while the enrolment is `DRAFT`. Body `{ providerKey, firstName, lastName, email, phone, dateOfBirth, residentialAddress, identityProvenance }`. |
| `GET /cards?cardholderPublicId=` | The person's cards. |
| `PUT /cards/{publicId}/status` | `{ "status": "on_hold", "reason": "lost" }` to freeze (`reason` required: `lost`, `stolen`, `customer_request`, `fraud_review`, `compliance`, `other`); `{ "status": "active" }` to unfreeze. Answers with the operation `SUBMITTED`; the card changes once it is `APPLIED`. The dashboard shows "Freeze requested — waiting for the issuer" meanwhile. Offered only while the card is `ACTIVE` or `ON_HOLD`. |
| `PUT /cards/{publicId}/pin` | Change PIN: `{ oldPin, newPin }`, 4 digits each. Axys and HyperCard only; Interlace cards have no PIN. |
| `GET /cards/{publicId}/sensitive` | Reveal number, expiry and CVV. Throttled and audited. Read `kind` first (full, number only, hosted page or cardholder-direct). Allowed while `ACTIVE` or `ON_HOLD`. The dashboard hides the values after 60 seconds with a visible countdown and never stores them. |

Add-cardholder rules in the form: 18 or older; for Interlace, first name + space + last name at most 23 characters and postal code at most 15.

### 8.7 Card orders

Page: `card-orders.html`. Data file: `pages/js/data/cards.js` (`orders`, `quote`, `stateOf`, `chipOf`). Deep links: `?state=needs_attention|awaiting_payment|in_progress|completed|all`, `?issuer=`, `?q=` (also a cardholder or card ID), `?order=<publicId>`, `?new=1&cardholder=<publicId>`, `?new=1&card=<cardPublicId>` (top-up).

An order is a new card (`ISSUANCE`) or a top-up (`DEPOSIT`). It is paid at an address handed out for that order alone (`ORDER_ADDRESS`, the default) or from the partner balance (`PARTNER_BALANCE`, 8.7a). A paid order is carried out by the platform itself: there is no retry or "complete" call.

#### Card order object (`CardOrderResponseDto`)

```json
{
  "publicId": "3f6c1a2e-8b4d-4e0a-9c1f-2d7e5b8a6c40",
  "requestId": "ord-1795014319159-7e20a1",
  "type": "ISSUANCE",
  "status": "PENDING",
  "fulfilment": null,
  "fulfilmentReason": null,
  "paymentSource": "ORDER_ADDRESS",
  "providerKey": "AXYS",
  "network": "TRON",
  "cardProductPublicId": "cp_axys_vv_usd",
  "cardholderPublicId": "ch_5e1a02bc9d44",
  "cardPublicId": null,
  "nameOnCard": "AVA HADDAD",
  "remark": null,
  "requestedAmount": "100",
  "requestedCurrencyCode": "USD",
  "providerShareAmount": "121.5032",
  "serviceIssuanceFeeAmount": "6.5",
  "serviceDepositFeeAmount": "2.5",
  "partnerOwnFeeAmount": null,
  "owedAmount": "130.5032",
  "currencyCode": "USDT",
  "instruction": { "network": "TRON", "address": "TUL…", "memo": null, "amount": "130.5032", "currency": "USDT", "expiresAt": "2026-11-27T13:00:00Z" },
  "receivedAmount": null,
  "paidAt": null,
  "createdAt": "2026-11-27T12:00:00Z",
  "updatedAt": "2026-11-27T12:00:00Z"
}
```

- `status` (the payment): `PENDING` "Awaiting payment", `DETECTED` "Payment seen, confirming", `PAID` "Paid", `EXPIRED` "Window closed" (not final, and not proof nobody paid: a payment made inside the window can still be found, so the dashboard says "If you already sent it, leave this open rather than paying again"), `CANCELLED`, `NEEDS_REVIEW` "Needs review" (a person decides; not an error), `CLOSED` (closed by staff as it stood).
- `fulfilment` (null until `PAID`): `READY`, `AWAITING_ISSUER_FUNDS`, `SPENT` and null all read as one steady "Card being opened" / "Top-up being carried out"; `DELIVERED` "Card opened" / "Top-up credited"; `STALLED` "This card is held up" / "This top-up is held up"; `RETURNED` "Money returned to your balance".
- `fulfilmentReason` (only when `STALLED`), shown verbatim with who acts:

| Reason | Text |
| --- | --- |
| `ISSUER_REFUSED` | The provider refused it. A HyperCard application that gets re-reviewed moves on by itself; otherwise our team resolves it. |
| `OUTCOME_UNCONFIRMED` | The provider may have acted and nobody can confirm it yet. Do NOT order the same thing again — contact support. |
| `CARDHOLDER_NOT_APPROVED` | The cardholder is no longer approved by this provider. This clears by itself once they are approved again. |
| `PRODUCT_UNAVAILABLE` | This card product no longer opens cards. This clears by itself if the product comes back. |
| `CARD_NOT_ACTIVE` | The card being topped up is not active. This clears by itself once the card is active again. |
| `CANNOT_BE_CARRIED_OUT` | Our own attempt was refused before anything reached the provider. Our team resolves this. |
| other / none | Our team follows this up. Contact support if it does not clear by itself. |

- `instruction` is null for `PARTNER_BALANCE` orders. `instruction.amount` is `owedAmount` rounded **up** to the network's places (USDT: 6 on TRON, 18 on BSC); send exactly it. When `memo` is set it must be sent with the payment or it cannot be matched. The dashboard counts down to `expiresAt` and hides the countdown when it is null.
- Interlace is paid in USDT on TRON or BSC only ("This card is paid in USDT on the TRON or BNB Smart Chain (BSC) network only.") and prices to the cent.
- Shipping addresses and tracking numbers are not part of the API.

The dashboard's tabs, KPIs and chips are computed client-side:

| Tab | Rule | Chips |
| --- | --- | --- |
| Needs attention | `NEEDS_REVIEW`, or `PAID` + `STALLED` | In review, Held up |
| Awaiting payment | `PENDING`, `DETECTED`, `EXPIRED` | Unpaid, Confirming, Window closed |
| In progress | `PAID`, fulfilment not final | Working |
| Completed | `DELIVERED` or `RETURNED` | Delivered, Returned |
| Cancelled (under All) | `CANCELLED`, `CLOSED` | Cancelled, Closed |

Balance-paid orders are marked "From balance" in the Paid via column.

#### Endpoints

| Call | Use |
| --- | --- |
| `GET /cards/orders` | Filters `type`, `status`, `network`, `cardPublicId`, `cardProductPublicId`, `cardholderPublicId`, `paymentSource`, `page`, `limit`. Answers `{ items, page, limit, total }`. |
| `GET /cards/orders/{publicId}` | One order. Reading never makes it advance. "Check now" on the pay step is this plain re-read; the pay step also re-reads every 15 s while the order is moving (live statuses, or `PAID` with fulfilment not final). Wait for `card_order.status_updated` otherwise. |
| `GET /cards/products?providerKey=` | Products with `currencyCode`, issuance fee and `depositLimits { minPerTransaction, maxPerTransaction, maxPerDay, minInitialDeposit, requiresInitialDeposit }`. |
| `GET /cards/products/{publicId}/funding-quote` | New-card quote. |
| `GET /cards/{publicId}/deposit-quote` | Top-up quote. |
| `GET /cards/orders/payment-sources` | `{ items: ["ORDER_ADDRESS", "PARTNER_BALANCE"] }`. Without `PARTNER_BALANCE` the dashboard hides "Pay from your balance" and says: "You pay each order at its own address. A prepaid partner balance is not enabled for your account — ask us if you would like one." |
| `POST /cards/orders/issuance` | `{ requestId, cardProductPublicId, cardholderPublicId, initialDepositAmount, network, paymentSource?, partnerOwnFee?, nameOnCard? }`. |
| `POST /cards/orders/deposit` | `{ requestId, cardPublicId, amount, network, paymentSource?, partnerOwnFee?, remark? }`. |
| `POST /cards/orders/{publicId}/cancel` | Only while nothing has been seen (`PENDING`, `EXPIRED`). `409` once money was seen. If a payment lands during the cancel the answer is `NEEDS_REVIEW`, not `CANCELLED`. The dashboard asks the user to type `CANCEL`, shows the amount to send and network, and says "If you have already sent the money, do not cancel". Buttons: "Keep the order" / "Cancel order". |

Quote fields (`CardFundingQuoteResponseDto`): `credited` (lands on the card), `depositCost` (includes the provider's `depositFee`), `issuanceFee`, `serviceIssuanceFee`, `serviceDepositFee { percent, amount, currencyCode }`, `total`, `payable { amount, currencyCode, network, decimals }`, `quotedAt`. The dashboard adds the partner's own fee and shows "Indicative. The order answers the exact figure." The service-deposit percent comes from the quote, never hard-coded.

Order rules: `requestId` is the partner's idempotency key, max 64 characters, shared by both order routes; the same body again answers the same order (`200`), a different body under the same key is `409`. Amounts are decimal strings with at most 8 decimals (Interlace: whole cents, at least 0.5; "Use whole cents — at most two decimals, like 25 or 25.50."). `initialDepositAmount` is `0` for a product that does not require an opening deposit, otherwise within `minInitialDeposit` and `maxPerTransaction`. `nameOnCard` (max 150) is required by Axys and refused by HyperCard and Interlace, which print the cardholder's own name; the dashboard prefills it from the profile. `remark` (max 255, optional, top-ups only) is sent to the provider and cannot be changed after ordering. `partnerOwnFee` is carried untouched inside `owedAmount` (the top-up form takes it as a percent of the amount and sends the figure). A `PARTNER_BALANCE` order is `PAID` at once and debits `owedAmount` rounded up to the network's places; a balance that does not cover it is `409`, a source not allowed is `403`.

### 8.7a Card balance

Page: `balance.html`. Data file: `pages/js/data/cards.js` (`balance`). Deep link `balance.html?network=TRON|BSC`. The menu entry appears only when `GET /cards/orders/payment-sources` includes `PARTNER_BALANCE`.

| Call | Answer |
| --- | --- |
| `GET /cards/balance` | `{ items: [{ network, currency, balance, lastMovementAt }] }`. One line per network and coin ever held; a balance spent down to `0` stays listed. No pending figure. |
| `GET /cards/balance/prefunding-address?network=TRON` | `{ network, currency, address, memo }`. Yours alone, same every time, no expiry. When `memo` is set it must go with every payment. `404` where none is set up. |
| `GET /cards/balance/statement?network=&page=&limit=` | Newest first: `{ entryPublicId, type, direction, amount, balanceAfter, network, currency, orderPublicId, transactionId, occurredAt }`. |

- `type`: `PREFUNDING_PAYMENT` "Money you paid in", `ORDER_PAYMENT` "Order paid", `ORDER_RETURN` "Order returned", `STAFF_ADJUSTMENT` "Correction by our staff". `direction` `CREDIT` or `DEBIT`; `amount` is always positive.
- Paying in: any amount, any number of times; credited once the network confirms it (announced by `partner_balance.entry_recorded`); send only on the network named. A balance is spent on card orders and cannot be withdrawn.

### 8.8 Issuers

Page: `issuers.html`. Data file: `pages/js/data/cards.js` (`issuers`, `webhooks`).

The page shows Axys (`AXYS`), Hypercard (`HYPERCARD`) and Interlace with its two variants: Merchant of record (`INTERLACE`, enabled) and Gateway (`INTERLACE_GATEWAY`, answering `400 Card provider "INTERLACE_GATEWAY" is not enabled` until enabled for the partner). Products are priced in USD; orders are paid in USDT on TRON or BSC. There is no per-issuer scope: the partner's key has `CARDS` or it has nothing.

Card webhook events: `cardholder.status_updated`, `card.status_updated`, `card.activated`, `card_order.status_updated`, `card_deposit.status_updated`, `card_transaction.updated` (and `partner_balance.entry_recorded` for the balance).

#### Proposals, not in the current backend

The dashboard keeps these; the API has no route for them yet:

- `GET /cards/issuers` — the issuer list on this page (name, `providerKey`, program, status, variants, `lastWebhookAt`, counts). Today it would be built from `GET /cards/products?providerKey=` per provider.
- `POST /cards/issuers/{providerKey}/test`, `/disconnect`, `/reconnect` — Test connection and Disconnect.
- `GET /cards/webhook-health` — delivery counts per card event for the "Card webhooks" card.
- `GET /cards/{publicId}/balance` and `GET /cards/{publicId}/transactions` — the card view's spend power, ledger balance and transactions table, if the backend does not already publish them under another path.

### 8.9 Reports: exports, statements, reconciliation

Page: `reports.html` with tabs Exports, Statements and Reconciliation (`?tab=statements`). Data file: `pages/js/data/reports.js`. Session only (there is no `REPORTS` key scope; proposal, not in the current backend).

#### Exports

Export object:

```json
{
  "object": "export",
  "exportId": "exp_7d21c0a9f3",
  "type": "TRANSACTIONS",
  "from": "2026-11-01",
  "to": "2026-11-26",
  "format": "CSV",
  "includeTest": false,
  "status": "READY",
  "rowCount": 48,
  "fileName": "transactions_2026-11-01_2026-11-26.csv",
  "createdAt": "2026-11-26T08:10:00Z",
  "createdBy": "finance@theorangecard.com",
  "expiresAt": "2026-12-03T08:10:00Z"
}
```

`type` is `TRANSACTIONS`, `PAYOUTS`, `REFUNDS`, `FEES` or `CARD_ORDERS`. `format` is `CSV` or `JSON`.

| Method and path | Permission | Notes |
| --- | --- | --- |
| `GET /reports/exports` | `reports:read` | List, newest first |
| `POST /reports/exports` | `reports:write` | Starts a job; returns `202` with status `GENERATING` |
| `GET /reports/exports/{exportId}` | `reports:read` | Poll until `READY` (or listen for the `export.ready` in-app notification) |
| `GET /reports/exports/{exportId}/download` | `reports:read` | `302` to a signed URL valid for 5 minutes |
| `DELETE /reports/exports/{exportId}` | `reports:write` | Removes the file for everyone |

Create request:

```json
{ "type": "PAYOUTS", "from": "2026-10-28", "to": "2026-11-26", "format": "CSV", "includeTest": false, "filters": { "status": ["paid"] } }
```

Rules: `from` ≤ `to`, range at most 366 days, `to` not in the future. Files expire after 7 days. The CSV columns match the dashboard's CSV buttons (see [section 12](#12-security-requirements) for formula-injection handling).

#### Statements

```json
{
  "object": "statement",
  "period": "2026-10",
  "currency": "USD",
  "gross": "61874.15",
  "fees": "1418.90",
  "refunds": "912.40",
  "net": "59542.85",
  "payouts": "52300.00",
  "status": "CLOSED"
}
```

`net = gross − fees − refunds`. Amounts are USD equivalent.

| Method and path | Permission |
| --- | --- |
| `GET /reports/statements?year=2026` | `reports:read` |
| `GET /reports/statements/{period}.csv` | `reports:read` |
| `GET /reports/statements/{period}.pdf` | `reports:read` (the prototype says PDF "arrives with the backend") |

CSV columns: `period, gross_usd, fees_usd, refunds_usd, net_usd, payouts_usd, status` (`MONTH_TO_DATE` or `FINAL`).

#### Reconciliation

Settlement batch object:

```json
{
  "object": "settlement_batch",
  "batchId": "stl_cm_20261126",
  "provider": "Crossmint",
  "currency": "USD",
  "expected": "3549.80",
  "received": "3488.75",
  "difference": "-61.05",
  "settledAt": "2026-11-26T02:15:00Z",
  "status": "MISMATCH",
  "items": [
    { "kind": "MISSING_FROM_SETTLEMENT", "requestId": "req_8f3a91c2e7", "referenceId": "ORD-10492", "amount": "25.00" },
    { "kind": "FEE_CHARGED_TWICE", "requestId": "req_e04b7a19c5", "referenceId": "ORD-10487", "amount": "1.05" }
  ],
  "resolvedBy": null,
  "resolvedAt": null,
  "resolutionNote": null
}
```

`kind` is `MISSING_FROM_SETTLEMENT`, `FEE_CHARGED_TWICE`, `UNDERPAID_BY_PROVIDER` or `UNEXPECTED_NETWORK_FEE`.

| Method and path | Permission | Notes |
| --- | --- | --- |
| `GET /reports/settlements` | `reports:read` | Filters: `provider`, `status`, `settled_from`, `settled_to`, `difference_min`, `difference_max` |
| `GET /reports/settlements/summary?range=7d` | `reports:read` | KPI strip: matched count, mismatched count, open difference per currency |
| `GET /reports/settlements/{batchId}` | `reports:read` | |
| `POST /reports/settlements/{batchId}/resolve` | `reports:write` | Body `{ "note": "Credited in next batch" }`; status becomes `RESOLVED` |

### 8.10 API keys

Page: `api-keys.html` (`?scope=cards` opens Create with Cards preselected). Data file: `pages/js/data/developers.js` (`apiKeys`, `offerings`). Session (JWT) only. Permission `keys:manage`.

Real routes (Part 7 of the handoff): `GET /dashboard/api-keys`, `POST /dashboard/api-keys`, `PATCH /dashboard/api-keys/{keyId}` (allowed offerings only), `DELETE /dashboard/api-keys/{keyId}` (revoke). Everything else in this section is marked **Proposal, not in the current backend**.

#### API key object

```json
{
  "keyId": "pk_b180d98bee5b",
  "label": "integrated-widget-partner-example",
  "status": "ACTIVE",
  "scopes": ["PAYMENTS", "WIDGET"],
  "allowedOfferings": [
    "BLOCKCHAIN_RAIL",
    "CROSSMINT.ONRAMP.EXTERNAL_WALLET.PAYIN",
    "CROSSMINT.ONRAMP.EXTERNAL_WALLET.QUERY",
    "FORUMPAY.PAYMENT_API.START_PAYMENT.PAYIN"
  ],
  "lastUsedAt": "2026-11-27T10:25:00Z",
  "createdAt": "2026-09-03T08:02:00Z"
}
```

The secret is never part of this object.

- `keyId`: `pk_<12 hex>`. The prototype shows `pk_live_…` / `pk_test_…` IDs because it keeps the Test/Live proposal below.
- `label`: optional, at most 100 characters (the API answers `400` above that). A key without a label shows as "Unlabeled key".
- `scopes`: `PAYMENTS`, `CARDS`, `REFUNDS`, `WIDGET`. `REFUNDS` is deliberately not part of `PAYMENTS`: a key needs it explicitly to refund. `WIDGET` opens hosted checkout sessions (8.22). The dashboard shows them as Payments API, Cards API, Refunds API and Widget API.
- `allowedOfferings`: `null` means **Unlimited** (everything the account is granted, including later grants). Otherwise at most 50 entries, each either a bare gateway key such as `FORUMPAY` (every offering of that gateway, including later ones) or a full offering ID. The valid set comes from the partner's own grants (`GET /dashboard/settings` → `allowedOfferings`). When the account has no grants yet, the picker says: "No offerings granted to your account yet. A key you mint now reaches everything the platform grants you later."
- **The list records intent only.** The payment routes do not yet enforce it; a limited key still reaches everything the account is granted today. The dashboard says so next to the picker.

#### `GET /dashboard/api-keys`

Returns an array of key objects. Filtering by environment, `q` and sorting happen in the dashboard (server-side filters are a proposal).

#### `POST /dashboard/api-keys`

```json
{
  "label": "Production checkout",
  "scopes": ["PAYMENTS", "CARDS"],
  "allowedOfferings": ["FORUMPAY"]
}
```

- `label` optional (max 100); `scopes` required, at least one; `allowedOfferings` sent only when the list is not empty (omitted = Unlimited), max 50.
- Response `201` carries the full secret once (`keyId.secret`), the only time it is returned. The dashboard shows it with a copy button and an "I have copied this key" acknowledgement before the dialog can close. Responses carrying a secret send `Cache-Control: no-store`.
- **Proposal, not in the current backend:** `environment` (`test` / `live`) and `ipAllowlist` (IPv4 or CIDR, up to 20) on create.

#### `PATCH /dashboard/api-keys/{keyId}`

Body `{ "allowedOfferings": [...] }` or `{ "allowedOfferings": null }` to lift the limit. The field is required; nothing else can be changed. Scopes are fixed after creation; create a new key to change them.

**Proposal, not in the current backend:** renaming (`{ "label": "Checkout v2" }`), as offered by the row menu's Rename.

#### `POST /api-keys/{keyId}/rotate` (proposal)

**Proposal, not in the current backend.** Creates a new secret with the same key ID; the old secret keeps working for 24 hours. Today the only way to replace a secret is to create a new key and revoke the old one.

#### `DELETE /dashboard/api-keys/{keyId}`

Revokes the key. Requests with it fail immediately with `401`. Cannot be undone.

### 8.11 Webhooks

Page: `webhooks.html`. Data file: `pages/js/data/developers.js` (`webhookEndpoints`, `webhookDeliveries`, `webhookEvents`, `webhookRetryMinutes`). Session (JWT) only. Permission `webhooks:manage`.

Limits: at most 10 endpoints per **account** (not per environment; `POST` answers `409` "You already hold 10."). A failed delivery is retried 1, 5, 30 and 120 minutes later: 5 attempts in all, then it is dead-lettered.

#### Endpoint object

```json
{
  "publicId": "3c1f9a2e-7b04-4d6e-8a15-0f2b9c4d7e61",
  "url": "https://cards.theorangecard.com/hooks/issuing",
  "description": "Card program lifecycle",
  "enabledEvents": ["card.*", "card_order.status_updated", "cardholder.status_updated"],
  "status": "ENABLED",
  "createdAt": "2026-08-20T09:30:00Z",
  "updatedAt": "2026-08-20T09:30:00Z"
}
```

- `status` is `ENABLED` or `DISABLED`, nothing else. The dashboard's red "Failing" chip is a separate **health** indicator it computes from recent deliveries (the latest delivery to an enabled endpoint did not get through); it is not a status and not a filter value.
- `enabledEvents`: exact types, `<group>.*` (the group is the text **before the first dot**, so `card.*` does not include `card_order.*`) or `*` (everything, including types added later). Stored normalised: trimmed, de-duplicated, sorted, and `["*"]` alone when `*` is present. `card.otp_code` carries a one-time code; the dashboard tags it OTP.
- `description`: up to 100 characters, nullable; blank or `null` clears it. `url`: `https` only, up to 500 characters; a host that is `localhost`, has no dot, or is or resolves to a private, loopback, link-local or reserved address is refused.
- The signing secret is **never** part of this object and can never be read again. It is answered once, by create and by rotate-secret. The dashboard shows only a masked placeholder afterwards.

#### Routes

| Method and path | Notes |
| --- | --- |
| `GET /dashboard/webhook-endpoints` | `{ items: [endpoint] }`, oldest first; deleted ones left out |
| `POST /dashboard/webhook-endpoints` | Body `{ url, description?, enabledEvents }`. Always starts `ENABLED` (the create form has no status control). `201` endpoint plus `secret`, shown once. `409` at 10 |
| `GET /dashboard/webhook-endpoints/{endpointPublicId}` | One endpoint |
| `PATCH /dashboard/webhook-endpoints/{endpointPublicId}` | Any of `url`, `description`, `enabledEvents`, `status`. `DISABLED` dead-letters deliveries still waiting to be sent ("dropped, marked failed"); `ENABLED` resumes for new events only |
| `DELETE /dashboard/webhook-endpoints/{endpointPublicId}` | Final. `204`. Deliveries still waiting for it are dead-lettered; its past deliveries stay in the queue |
| `POST /dashboard/webhook-endpoints/{endpointPublicId}/rotate-secret` | Endpoint plus the new `secret`, shown once. The old secret stops working immediately, including for deliveries still waiting to be retried. No overlap |
| `GET /dashboard/webhook-event-types` | `{ groups: ["payment", "card", …], eventTypes: ["payment.status_updated", …] }` |
| `GET /dashboard/webhooks` | Delivery queue, see below |
| `GET /dashboard/webhooks/{publicId}` | One delivery |

There is no reveal route: the secret cannot be shown again. The dashboard reuses one "shown once" panel for create and rotate, with a copy button and an acknowledgement before it closes.

#### Delivery queue: `GET /dashboard/webhooks`

Query: `page` (default 1), `limit` (default 20), `status` (`PENDING`, `DELIVERED`, `DEAD_LETTER`), `endpointPublicId` (exact match on one of your endpoints, deleted ones included; another partner's or an unknown ID matches nothing). Response `{ items, page, limit, total }`.

```json
{
  "publicId": "7a1e4c20-9d3b-4f58-8e61-2c0b7f9a3d15",
  "endpointPublicId": "3c1f9a2e-7b04-4d6e-8a15-0f2b9c4d7e61",
  "eventType": "cardholder.status_updated",
  "status": "DEAD_LETTER",
  "attemptCount": 5,
  "lastResponseStatus": 404,
  "lastError": "HTTP 404",
  "deliveredAt": null,
  "createdAt": "2026-11-27T11:52:00Z"
}
```

| Status | Label | Notes |
| --- | --- | --- |
| `PENDING` | Pending / retrying | Not delivered yet. There is no separate retrying state |
| `DELIVERED` | Delivered | |
| `DEAD_LETTER` | Dead letter (filter: "Dead letter (failed)") | After 5 attempts, or when the endpoint was disabled or deleted |

- `attemptCount` counts failed attempts: `0` means delivered on the first try. The dashboard shows it as "0 / 5".
- The dashboard computes "Next attempt" for a `PENDING` delivery from `createdAt`, `attemptCount` and the 1, 5, 30, 120 minute schedule.
- "Last response" shows `lastError`, or `HTTP <lastResponseStatus>` (for example "HTTP 200", "HTTP 404").
- Deliveries with no `endpointPublicId` predate per-endpoint webhooks and show a "Legacy" chip.
- Filters in the dashboard: status (applies at once), endpoint UUID (exact, on Apply or Enter), Refresh.

#### Proposals, not in the current backend

- **Retry a dead letter.** The dashboard shows Retry only for `DEAD_LETTER` and would call `PATCH /dashboard/webhooks/{publicId}/retry`. The backend does not publish this route (only staff have `PATCH /webhook-deliveries/{publicId}/retry`), so today it would answer `404`.
- **Send test event**: `POST /dashboard/webhook-endpoints/{id}/test` with `{ "eventType" }`.
- **Delivery detail with duration, response body and attempt history.** The real delivery only has the fields above; the prototype adds `durationMs` and a sample response.
- The prototype's duplicate-URL rule was removed; the API allows two endpoints with the same URL.

### 8.12 Event logs and request logs

**Proposal, not in the current backend.** The whole Event logs page (`event-logs.html`, tabs API requests with a live tail, and Events) has no backend: none of the routes below exist. Data file: `pages/js/data/developers.js` (`apiRequests`, `events`, `simulateRequest`). Session only. Permission `logs:read`. Retention: 30 days (proposal).

#### Logged request object

```json
{
  "object": "api_request",
  "id": "rq_9a8b7c6d5e4f30",
  "time": "2026-11-27T11:59:15Z",
  "method": "POST",
  "path": "/payments",
  "status": 422,
  "durationMs": 212,
  "keyId": "pk_live_8c21…0b94f2a",
  "keyLabel": "Production checkout",
  "ip": "34.120.18.44",
  "requestBody": { "offeringId": "CROSSMINT.ONRAMP.EXTERNAL_WALLET.PAYIN", "requestId": "req_8f3a91c2e7", "referenceId": "ORD-10431", "amount": "25.00", "currency": "USD" },
  "responseBody": { "message": "Amount is below the offering minimum", "error": "Unprocessable Entity", "statusCode": 422 }
}
```

- The `X-Api-Key` header is never logged. `keyId` is stored; the dashboard shows it masked.
- Bodies are redacted before storage: any field named `secret`, `password`, `token`, `code`, `cvv`, `pan`, `cardNumber` becomes `"[redacted]"`.

| Method and path (all proposals) | Notes |
| --- | --- |
| `GET /logs/requests` | Filters: `status` (`all`, `2xx`, `4xx`, `5xx`), `method`, `path_contains`, `keyId`, `q`, `time_from`, `time_to`, `durationMs_min`, `durationMs_max`. Sort `time` |
| `GET /logs/requests/{id}` | Detail for the drawer |
| `GET /logs/requests/stream` | Live tail. Server-Sent Events, one `request` event per logged call. The dashboard pauses it when the tab is hidden |
| `GET /events` | Filters: `type`, `objectId`, `q`, `created_from`, `created_to` |
| `GET /events/{eventId}` | Event with its flat payload and `deliveries: { delivered, total }` |

If Server-Sent Events are not possible, the dashboard can poll `GET /logs/requests?time_from=<last>` every 5 seconds.

### 8.13 Docs: offerings, go-live checklist

Page: `docs.html`.

#### `GET /offerings`

Key (any scope) + session.

```json
{
  "object": "list",
  "data": [
    {
      "offeringId": "CROSSMINT.ONRAMP.EXTERNAL_WALLET.PAYIN",
      "provider": "Crossmint",
      "product": "PAYMENT_API",
      "variant": "START_PAYMENT",
      "action": "PAYIN",
      "method": "FIAT_CARD",
      "currencies": ["USD", "AED"],
      "minAmount": "1.00",
      "requiredFields": ["offeringId", "requestId", "amount", "currency"],
      "nextStep": "Customer pays by card on a hosted page"
    }
  ]
}
```

The create payment drawer reads labels, minimums and currencies from here instead of its hard-coded list.

#### `GET /onboarding/checklist`

Session. Shared across the team.

```json
{
  "steps": [
    { "id": "key", "title": "Create a Test API key", "done": true, "doneAt": "2026-11-02T11:30:00Z", "auto": true },
    { "id": "payment", "title": "Make a test payment", "done": true, "doneAt": "2026-11-02T11:42:00Z", "auto": true },
    { "id": "webhook", "title": "Add a webhook endpoint and send a test event", "done": false, "auto": true },
    { "id": "golive", "title": "Request go-live", "done": false, "requested": false, "requestedAt": null }
  ]
}
```

The server marks the first three steps done automatically (a Test key exists, a Test payment reached `PAID`, a test event got a `2xx`). The prototype lets the user tick steps by hand; with the backend, a manual tick is a fallback only.

#### `POST /onboarding/go-live`

Session. Permission `golive:request`. Sends the integration to the account manager for review.

```json
{ "status": "REQUESTED", "requestedAt": "2026-11-27T12:00:00Z", "requestedBy": "pocket@pocket.com" }
```

`409` if a request is already open. `422` with the missing step IDs if the checklist is not complete.

#### API explorer

The explorer on Docs runs only in Test mode. It calls the real Test API with the user's session (not a pasted key): `POST /payments`, `GET /payments/{requestId}`, `POST /payments/{requestId}/cancel`, `GET /payments/options`. The server must reject explorer calls with `Portal-Environment: live` (`403`).

### 8.14 Team, invites and roles

Page: `team.html` ("Invite your team" in the sidebar). Data file: `pages/js/data/team.js`. Session only.

| Method and path | Permission | Notes |
| --- | --- | --- |
| `GET /team/members` | any role | Members with role, 2FA and last active |
| `PATCH /team/members/{userId}` | `team:manage` | `{ "role": "Developer" }`. Recent auth. Not yourself |
| `DELETE /team/members/{userId}` | `team:manage` | Signs them out everywhere and removes access. Not yourself; not the last Admin |
| `GET /team/invites` | `team:manage` | Pending invites |
| `POST /team/invites` | `team:manage` | Up to 10 emails per call |
| `POST /team/invites/{inviteId}/resend` | `team:manage` | New link; old link stops working |
| `DELETE /team/invites/{inviteId}` | `team:manage` | Revoke |
| `GET /team/roles` | any role | Roles, descriptions and the permission matrix |

Member:

```json
{ "object": "member", "userId": "usr_04", "name": "Priya Nair", "email": "priya@theorangecard.com", "role": "Developer", "twoFactor": false, "lastActiveAt": "2026-11-26T17:05:00Z" }
```

Create invites:

```json
{ "emails": ["omar@theorangecard.com", "dev-contractor@studio-nine.io"], "role": "Developer" }
```

```json
{
  "created": [ { "object": "invite", "inviteId": "inv_03", "email": "omar@theorangecard.com", "role": "Developer", "sentAt": "2026-11-27T12:00:00Z", "expiresAt": "2026-12-04T12:00:00Z" } ],
  "skipped": [ { "email": "dev-contractor@studio-nine.io", "reason": "ALREADY_INVITED" } ]
}
```

Invite links expire after 7 days. Skip reasons: `ALREADY_MEMBER`, `ALREADY_INVITED`, `INVALID_EMAIL`.

Roles:

```json
{
  "roles": [
    { "id": "Admin", "description": "Everything, including team, security and go-live." },
    { "id": "Developer", "description": "API keys, webhooks, docs and test payments." },
    { "id": "Finance", "description": "Payments, refunds, payout approval and reports. Never sees API keys." },
    { "id": "Viewer", "description": "Read-only access to payments, cards and reports." }
  ],
  "matrix": [
    { "area": "Payments", "roles": ["Admin", "Developer", "Finance"] },
    { "area": "Refunds", "roles": ["Admin", "Finance"] },
    { "area": "Payouts approval", "roles": ["Admin", "Finance"] },
    { "area": "Cards", "roles": ["Admin", "Developer"] },
    { "area": "API keys", "roles": ["Admin", "Developer"] },
    { "area": "Webhooks", "roles": ["Admin", "Developer"] },
    { "area": "Reports", "roles": ["Admin", "Developer", "Finance", "Viewer"] },
    { "area": "Team and settings", "roles": ["Admin"] }
  ]
}
```

### 8.15 Settings

Page: `settings.html`, tabs Organization, Security, Checkout, Notifications and Appearance (`?tab=`). One save bar saves the first four tabs; leaving the page with unsaved changes asks to save first. Appearance is a per-user preference and saves on its own (section 8.18). One-time passcodes on the Security tab are per user too (section 8.20). Session only. Reading: any role. Writing: `settings:manage`.

#### `GET /settings` and `PATCH /settings`

`PATCH` accepts any subset of the object; the server validates every field it receives and returns all errors at once (`errors[]` with `field` paths such as `organization.supportEmail`), so the dashboard can jump to the first one.

```json
{
  "organization": {
    "displayName": "The Orange Card",
    "legalName": "Orange Card Payments FZ-LLC",
    "supportEmail": "help@theorangecard.com",
    "country": "AE",
    "phone": { "countryCode": "AE", "number": "4 123 4567" },
    "timezone": "Asia/Dubai",
    "reportingCurrency": "USD"
  },
  "security": {
    "require2fa": false,
    "sessionTimeoutMinutes": 60,
    "ipAllowlist": ["94.200.18.0/24"]
  },
  "checkout": {
    "checkoutReturnUrl": "https://shop.theorangecard.com/checkout/return"
  },
  "notifications": {
    "rules": {
      "successRateDrop": { "enabled": true, "thresholdPct": 90 },
      "webhookFailing": { "enabled": true },
      "payoutAwaitingApproval": { "enabled": true },
      "dailySummary": { "enabled": false }
    },
    "channels": { "email": true, "inApp": true },
    "recipients": ["pocket@pocket.com", "ops@theorangecard.com"]
  }
}
```

Validation (mirrors the form):

| Field | Rule |
| --- | --- |
| `displayName` | 1–60 characters |
| `legalName` | 1–120 characters |
| `supportEmail` | Valid email, up to 120 characters |
| `country`, `phone.countryCode` | ISO 3166-1 alpha-2 from the supported list |
| `phone.number` | Digits and spaces, 6–15 characters |
| `timezone` | IANA name |
| `reportingCurrency` | `USD`, `USDC`, `USDT`, `AED` |
| `sessionTimeoutMinutes` | One of 15, 30, 60, 240, 480 |
| `ipAllowlist` | IPv4 or CIDR, up to 2,000 characters in total. Saving a list that excludes the caller's own IP fails with `422 WOULD_LOCK_OUT` |
| `checkoutReturnUrl` | Nullable. `https://`, valid public hostname |
| `thresholdPct` | Integer 50–99 (the form's rule) |
| `recipients` | Up to 10 valid emails |

Turning on `require2fa` and changing `ipAllowlist` need recent auth.

**Checkout return URL (real backend).** One field, `checkoutReturnUrl` (nullable), read from `GET /dashboard/settings` and written with `PATCH /dashboard/settings/checkout-return-url` body `{ "checkoutReturnUrl": "https://…" }`. After a hosted checkout the buyer's browser goes there with only `?requestId=<id>` appended (no status: read the payment or wait for the webhook). Empty state: "No browser redirect configured." The hosts a per-session `returnUrl` may use are set by staff; the Checkout tab shows them read-only. Separate success and cancel URLs and partner-editable return domains are not in the backend.

#### Sessions (Settings → Security)

| Method and path | Notes |
| --- | --- |
| `GET /sessions` | The current user's signed-in sessions |
| `DELETE /sessions/{sessionId}` | Sign out one session |
| `POST /sessions/revoke-others` | Sign out every session except the current one |

```json
{ "object": "session", "sessionId": "ses_02", "device": "Safari on iPhone", "city": "Dubai", "country": "AE", "ip": "94.200.18.77", "lastActiveAt": "2026-11-27T07:40:00Z", "current": false }
```

#### `POST /organization/close-request`

Permission `settings:manage`. Recent auth. Sends a close request to the account manager; nothing is deleted automatically.

### 8.16 Support and system status

Page: `support.html` (`?request=req_…` prefills a new request about that payment). Data file: `pages/js/data/support.js`. Session only. Any role.

| Method and path | Notes |
| --- | --- |
| `GET /support/tickets` | Filters: `status`, `q` |
| `GET /support/tickets/{ticketId}` | With the thread |
| `POST /support/tickets` | New request |
| `POST /support/tickets/{ticketId}/messages` | Reply. Body `{ "text": "…" }`, up to 2,000 characters |
| `GET /status` | Public, no auth needed. Component states |

Ticket:

```json
{
  "object": "ticket",
  "ticketId": "TKT-2041",
  "subject": "Card payments declined with 3-D Secure error",
  "topic": "Payments",
  "priority": "Normal",
  "status": "WAITING",
  "requestId": "req_5d4410ee09",
  "updatedAt": "2026-11-27T09:20:00Z",
  "thread": [
    { "from": "pocket@pocket.com", "staff": false, "at": "2026-11-26T18:50:00Z", "text": "Several card payments failed tonight with \"3-D Secure authentication failed\". Example: req_5d4410ee09." },
    { "from": "Portal support", "staff": true, "at": "2026-11-27T09:20:00Z", "text": "Crossmint confirms the issuer rejected the challenge. …" }
  ]
}
```

New request: `{ "subject", "topic", "priority", "requestId", "message" }`. `topic` is one of Payments, Payouts, Cards, Webhooks, API, Account. `priority` is Low, Normal or Urgent (Urgent pages the on-call engineer). `requestId` is optional and must match `req_` followed by 6–32 letters or digits. Message text is stored and shown as plain text, never as HTML.

Status:

```json
{
  "updatedAt": "2026-11-27T11:58:00Z",
  "components": [
    { "name": "Payments API", "state": "OPERATIONAL", "note": "99.99% uptime, last 30 days" },
    { "name": "ForumPay", "state": "DEGRADED", "note": "Slower crypto confirmations since 08:10 UTC" }
  ]
}
```

`state` is `OPERATIONAL`, `DEGRADED` or `OUTAGE`.

### 8.17 Search

The ⌘K palette searches records and pages. Today each page fills `Portal.searchIndex` with its own sample rows. With the backend, one endpoint serves the palette.

#### `GET /search?q=ORD-10489&limit=8`

Session. Environment-scoped. Results are filtered by the user's permissions.

```json
{
  "query": "ORD-10489",
  "results": [
    { "type": "payment", "id": "req_5d4410ee09", "label": "req_5d4410ee09", "hint": "ORD-10489 · 60.00 USD · Failed", "url": "transactions.html?payment=req_5d4410ee09" },
    { "type": "ticket", "id": "TKT-2041", "label": "Card payments declined with 3-D Secure error", "hint": "Support · Waiting on you", "url": "support.html" }
  ]
}
```

- An exact ID with a known prefix (`req_`, `po_`, `rf_`, `ch_`, `co_`, `card_`, `evt_`, `rq_`, `TKT-`) returns that record first.
- Otherwise search matches order references, emails, cardholder names and last 4 digits.
- Minimum query length 2, maximum 80. Rate-limited like other session calls. The dashboard debounces by 150 ms.

---

### 8.18 User preferences

Settings → Appearance offers Light, Dark and System (the default, which follows the device). The prototype keeps the choice in the browser (`portal:theme`). To make it follow a user across devices, store it per user:

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/me/preferences` | `{ "theme": "system" }` |
| PATCH | `/me/preferences` | Body `{ "theme": "light" \| "dark" \| "system" }`. Anything else fails with `400 VALIDATION_ERROR` |

- Session only. No permission needed: every user owns their own preferences.
- The browser applies its stored value before first paint, then reconciles with `GET /me/preferences` (or a `preferences` object inside `GET /me`, which saves a request).

### 8.19 Notifications

Used by the header bell (latest six items and the unread count) and the Notifications page (`notifications.html`: All, Unread and group filters; mark read or unread; delete). Session only, per user. Environment-scoped notifications (payments, developers) carry `environment`; the list returns both environments unless `environment` is sent.

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/notifications?limit=20&starting_after=ntf_…&unread=true&group=payments` | Newest first, cursor pagination. `group`: `payments`, `developers`, `cards` or `account` |
| GET | `/notifications/unread-count` | `{ "count": 5 }`. Polled by the bell every 60 seconds and on focus (or pushed with SSE later) |
| POST | `/notifications/{notificationId}/read` | Body `{ "read": true }`; `false` marks it unread |
| POST | `/notifications/read-all` | Marks every notification read |
| DELETE | `/notifications/{notificationId}` | Removes it for this user. `204` |

```json
{
  "object": "notification",
  "notificationId": "ntf_01",
  "group": "payments",
  "type": "payout.awaiting_approval",
  "severity": "warning",
  "title": "Payout awaiting approval",
  "text": "po_0b4d5859c0 · 2,400.00 USDT to a TRC20 wallet needs a second admin.",
  "url": "payouts.html?payout=po_0b4d5859c0",
  "environment": "live",
  "read": false,
  "createdAt": "2026-11-27T11:42:00Z"
}
```

- `severity` is `info`, `success`, `warning` or `danger` (the icon tone). `title` and `text` are plain text.
- `url` is a dashboard deep link. The dashboard only follows relative links to its own pages.
- Types the prototype shows: `payout.awaiting_approval`, `webhook.endpoint_failing`, `usage.threshold` (75% and 90% of the API quota, section 8.1), `payments.success_rate_drop`, `payment.failed`, `issuer.scope_missing`, `team.member_joined`, `export.ready`, `support.replied`.
- Sources: alert rules and channels in Settings → Notifications (`notifications.channels.inApp` turns in-app delivery off), usage thresholds, issuer scope problems, team, export and support events.

```flow
title: How a notification is generated and read
{Alert rule matched; Usage at 75% or 90%; Payout awaiting approval; Endpoint failing; Issuer scope missing; Team, export or support event} -> Create the notification: group, type, severity, deep link
[In-app delivery on?]
  |no| (Other channels only)
  |yes| Store per user, with the environment -> Bell polls the unread count every 60 s and on focus
[User opens it?]
  |yes| POST /notifications/{notificationId}/read -> (Dashboard follows the relative deep link)
  |not now| (Stays unread on the Notifications page)
```

### 8.20 Two-factor and one-time passcodes

Settings → Security → One-time passcodes. Session only, for the signed-in user. Every call needs recent auth (section 8.1 `POST /auth/reauth`) except reading the status. The server generates and stores secrets; the browser never keeps them after setup.

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/me/2fa` | `{ "totp": { "enabled": true, "enabledAt": "…" }, "backupCodes": { "remaining": 8, "generatedAt": "…" } }`. Feeds the card's badge ("Authenticator on" or "Not set up") and button labels |
| POST | `/me/2fa/totp` | Starts setup or reset. Returns `{ "secret": "BASE32…", "otpauthUri": "otpauth://totp/The%20Orange%20Card:pocket%40pocket.com?secret=…&issuer=The%20Orange%20Card&algorithm=SHA1&digits=6&period=30" }`. RFC 6238, HMAC-SHA1, 6 digits, 30 s. Not active until verified; a pending secret expires after 10 minutes |
| POST | `/me/2fa/totp/verify` | `{ "code": "123456" }` (spaces ignored). Accepts ±1 time step for clock drift. Activates TOTP and returns `{ "enabled": true }`. Wrong code: `422 INVALID_CODE` ("That code didn't match…"). At most 5 attempts per 15 minutes |
| DELETE | `/me/2fa/totp` | Turns TOTP off. Needs a current code or the password. Refused with `409` when the organization requires 2FA |
| POST | `/me/2fa/backup-codes` | Generates 10 single-use codes (`xxxx-xxxx`, lowercase letters and digits without look-alikes) and invalidates the previous set. Returned once with `Cache-Control: no-store`; stored hashed |
| POST | `/me/support-code` | `{ "code": "624499", "expiresAt": "2026-11-27T12:05:00Z" }`. Six digits, valid 5 minutes, single use; a new one cancels the previous one |
| POST | `/support/verify-code` | Staff only (support tooling, not the dashboard). `{ "email", "code" }` → `{ "valid": true }` |

- The prototype generates the secret, codes and support code in the browser only to demonstrate the flow, and shows a live preview of the current TOTP code during setup. Production never shows the current code.
- Never return a TOTP secret or backup codes after the creation response. Audit-log every change (section 13).
- Sign-in with a backup code uses `POST /auth/two-factor` with `{ "challengeId", "backupCode": "k7mq-x2pd" }`.

```flow
title: Two-factor setup and verify
(Settings → Security: set up authenticator)
[Recent authentication?]
  |no| POST /auth/reauth with the password or a code
  |yes| Continue
POST /me/2fa/totp returns the secret, pending for 10 minutes -> Scan the QR code or type the key -> POST /me/2fa/totp/verify with the 6-digit code
[Code matches, ±1 time step?]
  |no| 422 INVALID_CODE, at most 5 tries per 15 minutes -> @POST /me/2fa/totp/verify with the 6-digit code
  |yes| TOTP enabled -> POST /me/2fa/backup-codes: 10 codes shown once -> (Change written to the audit log)
```

### 8.21 Payment links

Page: `payment-links.html` (round 12). Data file: `pages/js/data/payment-links.js`. Session (`/dashboard/widget/…`). Permissions `payments:read`, `payments:write`.

A payment link is a reusable checkout URL. Each time a customer opens it, a checkout session is created with `metadata.paymentLink` set to the link ID; once the customer pays, the session's `paymentRequestId` joins it to a payment in `GET /dashboard/payments`.

```json
{
  "id": "00000039-aaaa-4bbb-8ccc-000000000039",
  "title": "Smoke test card then USDC",
  "description": null,
  "currency": "USD",
  "amount": "20.00",
  "customerSetsAmount": false,
  "minAmount": null,
  "maxAmount": null,
  "method": { "id": "GUIDED", "label": "Card, then USDC" },
  "status": "ACTIVE",
  "url": "https://pay-api.example.com/l/<token>",
  "uses": 1,
  "stats": { "opened": 1, "paid": 0, "paidTotal": "0.00" },
  "createdAt": "2026-12-09T10:10:42.289Z",
  "disabledAt": null
}
```

- `customerSetsAmount: false` needs `amount`. With `true` the customer types the amount (`amount` null) within the optional `minAmount` and `maxAmount`; the form shows Minimum and Maximum (both optional) only then.
- `method` is one entry of `GET /dashboard/widget/payment-link-methods?currency=USD` → `{ currency, enabled, methods: [{ id, label, sublabel, … }] }`. Seen ids: `GUIDED` ("Card, then USDC"), `CARD` ("Card"), `FORUMPAY.PAYMENT_LINK.CRYPTOCURRENCY.PAYIN|USD|` ("Pay with crypto", min 1.00) and `FORUMPAY.PAYMENT_LINK.FIAT_CURRENCY.PAYIN|USD|` ("Pay by card", min 15.00); EUR offers the two ForumPay ones. `enabled: false` means checkout is off for that currency: the form says so and cannot make the link. There is no "Customer chooses" and no "Local bank transfer" way.
- `status`: `ACTIVE` or `DISABLED` (with `disabledAt`).
- `stats.paid` and `paidTotal` count sessions that are `PAID` or `PAID_LATE`.

| Method and path | Notes |
| --- | --- |
| `GET /dashboard/widget/payment-links` | `{ links: [...] }`, newest first. The page's tabs (Active, Disabled, All) filter in the dashboard |
| `POST /dashboard/widget/payment-links` | Body `{ title, description?, currency, amount?, customerSetsAmount, minAmount?, maxAmount?, method }`. Returns the link with `url` |
| `PATCH /dashboard/widget/payment-links/{id}` | `{ "status": "ACTIVE" }` or `{ "status": "DISABLED" }`. Disabled: new visitors see that the link is no longer available; checkouts already open can finish |
| `GET /dashboard/widget/payment-links/{id}/sessions` | `{ link, sessions: [...] }`: each session has `referenceId` (`link-…-n`, n is the attempt), `amount`, `currency`, `status`, `customer { name, email }`, `createdAt`, `expiresAt`, `url` and `paymentRequestId` (null until a payment exists) |
| `GET /dashboard/widget/payment-link-methods?currency=` | The ways of paying for that currency |

Session status (`WidgetSessionStatus`): `CREATED`, `PENDING`, `PAID`, `FAILED`, `EXPIRED`, `CANCELLED`, `PAID_LATE`. `PAID_LATE` is styled and counted like `PAID`; an `EXPIRED` session can still become `PAID_LATE`. The Transactions drawer's "Payment link & customer" section shows the attempt as "Attempt #n".

### 8.22 Checkout design, widget and on-ramp sessions

Page: `checkout-design.html` (round 12). Data file: `pages/js/data/checkout.js`. Session for the design and the tables; key with the `WIDGET` scope for sessions.

#### `GET /dashboard/widget/branding` and `PUT /dashboard/widget/branding`

`GET` returns `{ branding, defaults, design, crossmintPageConfigured, logoLimits }`:

```json
{
  "branding": { "displayName": null, "accent": null, "theme": null, "corners": null, "logoKind": null, "logoValue": null, "supportUrl": null, "termsUrl": null, "crossmintPage": null },
  "defaults": { "brandName": "Payment", "accent": "#2f6bff", "theme": "MIDNIGHT", "corners": "ROUNDED" },
  "design": { "themes": ["MIDNIGHT", "OCEAN"], "corners": ["ROUNDED", "SOFT"], "crossmintPages": ["OURS", "PROVIDER"] },
  "crossmintPageConfigured": true,
  "logoLimits": { "defaultMaxBytes": 24576 }
}
```

`PUT` sends only what changed; `null` clears a value back to the platform default. Rules: `theme` `MIDNIGHT`, `OCEAN`, `FOREST`, `EMBER`, `GRAPHITE`; `corners` `ROUNDED`, `SOFT`, `SHARP`; `accent` `#rrggbb`; `logoKind` `DATA` (with `logoValue` a base64 data URI of a PNG, JPEG or WebP, 24 KB decoded at most) or `LINK` (with `logoValue` an https URL on the partner's own host); `crossmintPage` `OURS` (our page with the partner's look), `PROVIDER` (Crossmint's own page) or `null` (our page where one is set up, else Crossmint's); links `https` only. New checkouts use the saved design; open ones keep theirs. Permission `settings:manage`.

When `crossmintPageConfigured` is `false`, the card payment page step shows: "Our own page is not set up on this environment yet, so card payments open on Crossmint's page whatever you choose here."

#### `GET /dashboard/widget/features`

```json
{ "checkout": true, "onramp": true, "buyThenPay": true, "skipQuestion": true, "payByCard": false, "limits": { "min": null, "max": null }, "orderWindowHours": 72, "purchaseWaitHours": 48 }
```

Set by the platform team; read only. The page shows four chips — Buy crypto by card (`onramp`), Buy first, then pay (`buyThenPay`), Always buy first (`skipQuestion`), Pay by card to you (`payByCard`) — and a line with the order window, the purchase wait and the limits (`null` = no minimum or maximum), plus a note on the stage messages the checkout receives (`OFFER`, `CHOOSE`, `BUY_FORM`, `BUY_WAIT`, `FUNDED`, `SENDING`, `PAID`, `CARD_FORM`, `CARD_WAIT`): hints for help text, never proof of payment.

#### Widget and on-ramp sessions

| Method and path | Notes |
| --- | --- |
| `POST /widget/sessions` | From the partner server (`WIDGET` scope). Body `{ "reference", "amount", "currency", "ways"?, "returnUrl"? }`; `ways` narrows to `BLOCKCHAIN_RAIL` and/or `FORUMPAY`. Returns the session with its `url` |
| `GET /widget/sessions/{id}` | Status `CREATED`, `PENDING`, `PAID`, `FAILED`, `EXPIRED`, `CANCELLED`, `PAID_LATE` |
| `POST /widget/onramp-sessions` | Card → crypto to the buyer's own wallet (`CROSSMINT.ONRAMP.EXTERNAL_WALLET.PAYIN`), with `reference` and `customer.email` |
| `GET /dashboard/widget/onramp-sessions` | The on-ramp sessions table (`limit` 1–100, `status`, `referenceId`): created, reference, amount, currency, wallet (masked), status. Status `CREATED`, `PENDING`, `PAID`, `FAILED`, `REJECTED`, `CANCELLED`, `ERROR`, `EXPIRED`, `REFUNDED`, `PARTIALLY_REFUNDED` |

### 8.23 Partner API paths used in the ForumPay guide

The Docs page (round 12) shows the paths of the live ForumPay guide. They overlap with this spec under different names. Until one set is chosen (15.1, question 11), both are listed:

| Live guide | This spec | Notes |
| --- | --- | --- |
| `GET /payments/options` | `GET /offerings` | Options also return min, max and currencies per offering |
| `GET /payments/quote?offeringId=&amount=&currency=` | none | Price and fees before creating a payment |
| `POST /payments/{requestId}/cancel` | `POST /payments/cancel` (body `requestId`) | `200` cancelled, `409` already final, `501` the provider cannot cancel, `503` provider unavailable |
| `POST /payments/payouts` | `POST /payouts` | ForumPay withdrawal |

Rate limit in the guide: 100 requests per minute per key; on `429`, `500` or `503` retry with backoff and the same `Idempotency-Key`.

## 9. Webhook events

The body is **flat**: `eventType` first, the object's fields, then `occurredAt`. There is no envelope and no event `id` in the body; de-duplicate on the `X-Webhook-Id` header (section 10), which is the same on every retry.

- Events can arrive out of order; use `occurredAt` and re-read the object when it matters.
- Receivers answer any `2xx`. Anything else is a failure and is retried after 1, 5, 30 and 120 minutes (5 attempts in all), then dead-lettered.
- Always branch on `eventType`, and acknowledge and ignore a type you do not handle.

```flow
title: Webhook delivery with retries and dead letter
(Event occurs) -> Sign timestamp.body with HMAC-SHA256 -> POST to the endpoint
[2xx?]
  |yes| (DELIVERED)
  |no| PENDING -> [5 attempts used?]
    |no| Wait 1, 5, 30, then 120 min -> @POST to the endpoint
    |yes| (DEAD_LETTER)
|endpoint disabled or deleted| PENDING deliveries -> (DEAD_LETTER)
```

The catalogue (`GET /dashboard/webhook-event-types`) has exactly these 12 types:

| Event | Group | Sent when |
| --- | --- | --- |
| `payment.status_updated` | payment | A payment changes status |
| `refund.status_updated` | refund | A refund changes status |
| `cardholder.status_updated` | cardholder | A cardholder's enrolment status changes with one provider |
| `card.status_updated` | card | A card's status moves (block, unblock, …) |
| `card.activated` | card | A card finished activation and is open |
| `card.otp_code` | card | A 3-D Secure one-time code (Interlace). **Sensitive**: carries `code`, `issuedAt`, `expiresAt` (about 7 minutes). Show it to the cardholder, never log it |
| `card_transaction.updated` | card_transaction | A card transaction is created or changes |
| `card_order.status_updated` | card_order | A card order's status or fulfilment changes |
| `card_deposit.status_updated` | card_deposit | A card top-up changes status |
| `partner_balance.entry_recorded` | partner_balance | An entry is posted to your balance statement |
| `widget_session.status_updated` | widget_session | A checkout (widget) session changes status |
| `onramp_session.status_updated` | onramp_session | An on-ramp session changes status |

Wildcards: `<group>.*` subscribes to every type of one group (the text before the first dot), `*` to everything; both include types added later.

Payload examples:

```json
{ "eventType": "payment.status_updated", "paymentPublicId": "pay_…", "gatewayKey": "MLT", "status": "PAID", "referenceNumber": "order-10293", "amount": "25.00", "currency": "AED", "occurredAt": "2026-08-01T12:00:05.000Z" }
```

```json
{ "eventType": "card.otp_code", "cardPublicId": "3f9a2c14-…", "cardholderPublicId": "7d0e2c4a-…", "code": "••••••", "issuedAt": "2026-11-27T11:50:00.000Z", "expiresAt": "2026-11-27T11:57:00.000Z", "occurredAt": "2026-11-27T11:50:00.000Z" }
```

```json
{ "eventType": "partner_balance.entry_recorded", "entryPublicId": "…", "type": "PREFUNDING_PAYMENT", "direction": "CREDIT", "amount": "2000", "balanceAfter": "11000", "network": "TRON", "currency": "USDT", "orderPublicId": null, "transactionId": "…", "occurredAt": "…" }
```

The payloads never include secrets or full card numbers (the OTP code is masked in the dashboard); the receiver calls the API with its key for more.

## 10. Webhook signatures

Each delivery is a `POST` with a JSON body and these headers:

| Header | Meaning |
| --- | --- |
| `X-Webhook-Signature` | Hex HMAC-SHA256, keyed by the endpoint's signing secret, of `<X-Webhook-Timestamp>.<raw body>`. No `v1=` prefix, one signature |
| `X-Webhook-Timestamp` | Milliseconds since epoch |
| `X-Webhook-Id` | The same on every retry. **De-duplicate on it** |
| `X-Webhook-Event` | The event type |

- Compute the HMAC over the raw body bytes, before any JSON parsing, and compare in constant time.
- Reject a timestamp more than 5 minutes (300,000 ms) from your clock, to stop replays.
- Rotating the secret stops the old one at once, including for deliveries still waiting to be retried. There is no overlap and no dual signature: deploy the new secret immediately.

Node example (also shown on the Docs page):

```js
import crypto from 'node:crypto';

// signature = X-Webhook-Signature (hex), timestamp = X-Webhook-Timestamp (milliseconds since epoch)
export function isValidSignature(rawBody, timestamp, signature, secret) {
  const expected = crypto.createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
  if (expected.length !== signature.length) return false;
  const ok = crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
  const fresh = Math.abs(Date.now() - Number(timestamp)) < 300000; // reject replays older than 5 minutes
  return ok && fresh;
}
```

## 11. Validation rules

The server re-checks every rule the dashboard checks. The UI rules are a convenience; these are the contract.

| Field | Rule | Where in the UI |
| --- | --- | --- |
| Payment `amount` | Decimal string, at most 20 integer digits and 18 decimals (`^\d{1,20}(\.\d{1,18})?$`), at least the offering minimum (ForumPay link crypto 1.00, link card 15.00, direct crypto 5.00) | Create payment |
| Payment `currency` | One the offering accepts (ForumPay USD or EUR; Crossmint on-ramp USD only) | Create payment |
| Payment `requestId` | Required, partner-generated, unique; 1–64 letters, digits, `-` and `_` in the dashboard. A taken one is `409` | Create payment |
| `referenceId` | Optional; 1–64 characters, letters, digits, `-` and `_` | Create payment |
| `providerParams` | Only the keys the offering's `fields` list. ForumPay direct crypto: `paymentType` (`USDT_TRC20`, `USDT`, `USDT_POLYGON`) and `clientIp` (IPv4), both required. Crossmint: optional `customerEmail` (local part ≤ 64, domain ≤ 190, total ≤ 254) | Create payment |
| `forwarding` | `PROVIDER` (default) or `BLOCKCHAIN_RAIL` (forwardable offering, USD only) | Create payment |
| Refund `amount` | More than 0 and at most `refundableAmount`, at the currency's scale (2 decimals) | Refund drawer, Refund a payment |
| Refund `requestId` | Required, unique per payment; same id and amount replays, a different amount is `409` | Refund drawer (generated) |
| Refund `referenceId` | Optional credit note / reference, ≤ 64 characters | Refund drawer |
| Refund reason | Optional free text, sent as `providerParams.refundReason` (≤ 200 in the dashboard) | Refund drawer |
| Payout `amount` | USDT, more than 0, at most 6 decimals, at most what is available to withdraw. No minimum or fixed fee is published; the network fee comes out of the amount | New payout |
| Payout `chain` | `TRON`, `ETHEREUM` or `POLYGON` | New payout |
| Payout `destinationAddress` | Tron `^T[1-9A-HJ-NP-Za-km-z]{33}$`; Ethereum and Polygon `^0x[0-9a-fA-F]{40}$` (format only; also check the EIP-55 checksum when mixed case) | New payout |
| Payout `referenceId` | 1–40 characters, letters, digits, `.`, `-`, `_` | New payout |
| Payment link amount | Fixed: more than 0, at least the method's minimum. Customer types it: optional `minAmount` and `maxAmount`, `maxAmount` ≥ `minAmount` | Payment links |
| Cardholder name | Starts with a letter; letters, apostrophe, space and hyphen; 1–40 characters | Add cardholder |
| Cardholder email | As above | Add cardholder |
| Cardholder phone | Digits and spaces, 6–15 characters, plus a country code | Add cardholder |
| Date of birth | 18 years or older, at most 120 | Add cardholder |
| Card spending limit | 10.00–25,000.00 per month | New card order |
| Shipping | Street ≥ 4 characters, city ≥ 2, postal code `^[A-Za-z0-9 -]{3,10}$`, country required (physical cards only) | New card order |
| API key label | Optional, at most 100 characters | Create key, rename (proposal) |
| API key scopes | At least one of `PAYMENTS`, `CARDS`, `REFUNDS`, `WIDGET` | Create key |
| Allowed offerings | At most 50 entries; a bare gateway key or a full offering ID | Create key, Edit allowed offerings |
| IP allowlist entry | IPv4 or IPv4 CIDR (`/0`–`/32`) | Create key, Settings |
| Webhook URL | See [8.11](#811-webhooks) | Add endpoint |
| Webhook events | At least one; exact type, `<group>.*` or `*` | Add endpoint |
| Export range | `from` ≤ `to`, ≤ 366 days | New export |
| Invite emails | Valid emails, up to 10 per call, no duplicates | Invite members |
| Support message | 1–2,000 characters | New request, reply |
| Support `requestId` | `^req_[a-z0-9]{6,32}$` (case-insensitive) | New request |
| Search and filter text | ≤ 80 characters | Every toolbar |

## 12. Security requirements

1. **Server-side validation.** Every rule in [section 11](#11-validation-rules) is enforced on the server. Unknown fields are rejected (`400`) rather than ignored on create endpoints.
2. **Authorization on every call.** Check role permission, key scope, offering restriction, IP allowlist and environment for each request. Object lookups are always scoped to the organization and environment; a guessed ID from another partner returns `404`.
3. **Secrets are never retrievable after creation.**
   - API key secrets are returned once (create and rotate) and stored only as a hash.
   - Webhook signing secrets must be stored encrypted (they are needed to sign). They are answered once, on create and on rotate, and can never be revealed again.
   - Responses carrying secrets send `Cache-Control: no-store`.
   - Full card numbers, expiry and CVV come only from `POST /cards/{cardId}/details`: never stored, logged, cached or put in an export, event or webhook payload, and every call is audited.
4. **Masked keys in logs.** No log, export, error message or event payload contains `X-Api-Key` or a secret. Key IDs are shown masked (`pk_live_…94f2a`). Request and response bodies are redacted before storage (see [8.12](#812-event-logs-and-request-logs)).
5. **CSV and spreadsheet formula injection.** Server-generated CSV exports must neutralise cells that start with `=`, `+`, `-`, `@`, tab or carriage return by prefixing a single quote, and must quote every cell and double embedded quotes. This matches `Portal.downloadCsv` in the prototype. Money cells that are negative (`-61.05`) are exported as text with the same prefix, or the difference column is exported unsigned with a separate direction column; pick one and document it.
6. **Session security.** Cookie flags as in [2.2](#22-dashboard-session), CSRF token on state changes, `Origin` check, session rotation on sign-in and on role change, all sessions revoked on password change and member removal.
7. **Brute-force protection.** Rate limits on sign-in, 2FA and password reset; generic error messages that do not reveal whether an email exists.
8. **Transport and headers.** HTTPS only with HSTS. The dashboard's static host sends the same Content-Security-Policy as the pages' `<meta>` tag as an HTTP header, plus `frame-ancestors 'none'` (it has no effect in a meta tag), `X-Content-Type-Options: nosniff` and `Referrer-Policy: no-referrer`. The API sends CORS for the dashboard origin only.
9. **SSRF.** Webhook URLs are checked on save and on every delivery (see [8.11](#811-webhooks)). Delivery workers have no access to internal networks.
10. **Money safety.** Decimal arithmetic only. Idempotency keys on every money-moving `POST`. Payout approval cannot be done by the requester, and needs recent auth.
11. **Plain text everywhere.** Ticket messages, descriptions, names and references are stored and returned as plain text. The dashboard renders with `textContent` only, but other consumers (emails, exports) must also escape.
12. **Test and Live isolation.** Enforced in the data layer, not only in handlers.

## 13. Audit log

Every state-changing action is written to an append-only audit log, kept for at least one year (proposal; check the compliance requirement).

| Field | Example |
| --- | --- |
| `id` | `aud_8b1c…` |
| `at` | `2026-11-27T12:00:00Z` |
| `actor` | `{ "type": "user", "id": "usr_01", "email": "pocket@pocket.com" }` or `{ "type": "api_key", "id": "pk_live_8c21…" }` |
| `action` | `payout.approved` |
| `target` | `{ "type": "payout", "id": "po_a41f0c2e9b" }` |
| `environment` | `live` |
| `ip`, `userAgent` | Caller details |
| `changes` | Before and after for settings and roles (secrets never included) |

Actions to audit at minimum: sign-in, failed sign-in, 2FA changes, session revoke; API key create, rotate, revoke, rename; webhook create, update, delete and secret rotate; payment create and cancel; refund create; payout create, approve, reject, cancel; cardholder create, edit, suspend; card freeze and unfreeze; card details viewed or copied (`card.details_viewed`, with the reason); card order create, retry, cancel; issuer disconnect and reconnect; export create, download and delete; batch resolve; member invite, role change, removal; settings change; go-live request; account close request.

`GET /audit-log` (session, `team:manage`) lists entries with filters `actor`, `action` (comma-separated), `target`, `at_from`, `at_to`. The prototype has no audit page yet; it is a suggested addition to Settings → Security.

## 14. Endpoint summary

| Method | Path | Auth | Permission |
| --- | --- | --- | --- |
| POST | `/auth/sign-in` | none | |
| POST | `/auth/two-factor` | none | |
| GET | `/auth/oauth/{provider}/start`, `/callback` | none | |
| POST | `/auth/reauth` | session | |
| POST | `/auth/sign-out` | session | |
| POST | `/auth/password-reset`, `/confirm` | none | |
| POST | `/invites/{token}/accept` | none | |
| GET | `/me`, `/me/usage` | session | |
| GET, PATCH | `/me/preferences` | session | own |
| GET | `/me/2fa` | session | own |
| POST, DELETE | `/me/2fa/totp` | session, recent auth | own |
| POST | `/me/2fa/totp/verify`, `/me/2fa/backup-codes`, `/me/support-code` | session, recent auth | own |
| GET | `/notifications`, `/notifications/unread-count` | session | own |
| POST | `/notifications/{id}/read`, `/notifications/read-all` | session | own |
| DELETE | `/notifications/{id}` | session | own |
| GET | `/dashboard/analytics/kpis` (`/metrics/volume` daily series is a proposal) | session | `payments:read` |
| GET | `/payments`, `/payments/{requestId}`, `/payments/options` (key); `/dashboard/payments`, `/dashboard/payments/{requestId}` (session) | key + session | `payments:read` |
| POST | `/payments` | key + session | `payments:write` |
| POST | `/payments/{requestId}/cancel` (no body; only offerings with `related.CANCEL`) | key | `payments:write` |
| GET | `/payments/{requestId}/refunds` (portal-wide `/refunds` is a proposal) | key (`REFUNDS`) | `payments:read` |
| POST | `/payments/{requestId}/refunds` | key (`REFUNDS`) | `refunds:write` |
| GET | Available to withdraw and the payouts list (proposals); a payout is read with `/payments/{requestId}` | key + session | `payouts:read` |
| POST | `/payments/payouts` (USDT, no cancel) | key | `payouts:write` |
| POST | `/payouts/{payoutId}/approve`, `/reject` (Portal proposal) | session | `payouts:approve` |
| GET | `/cards/cardholders`, `/cards/cardholders/{id}` | key + session | `cards:read` |
| POST | `/cards/cardholders` | key + session | `cards:write` |
| PATCH | `/cards/cardholders/{id}` | key + session | `cards:write` |
| POST | `/cards/cardholders/{id}/suspend` | key + session | `cards:write` |
| GET | `/cards` | key + session | `cards:read` |
| POST | `/cards/{cardId}/freeze`, `/unfreeze` | key + session | `cards:write` |
| POST | `/cards/{cardId}/details` | session, recent auth | `cards:reveal` |
| GET | `/cards/orders`, `/cards/orders/{id}` | key + session | `cards:read` |
| POST | `/cards/orders`, `/cards/orders/{id}/retry`, `/cancel` | key + session | `cards:write` |
| GET | `/cards/issuers` | key + session | `cards:read` |
| POST | `/cards/issuers/{name}/test` | key + session | `cards:read` |
| POST | `/cards/issuers/{name}/disconnect`, `/reconnect` | session | `cards:write` |
| GET | `/cards/webhook-health` | session | `cards:read` |
| GET | `/reports/exports`, `/reports/exports/{id}`, `/download` | session | Proposal, not in the current backend |
| POST | `/reports/exports` | session | Proposal, not in the current backend |
| DELETE | `/reports/exports/{id}` | session | Proposal, not in the current backend |
| GET | `/reports/statements`, `/{period}.csv`, `/{period}.pdf` | session | Proposal, not in the current backend |
| GET | `/reports/settlements`, `/summary`, `/{batchId}` | session | Proposal, not in the current backend |
| POST | `/reports/settlements/{batchId}/resolve` | session | `reports:write` |
| GET | `/dashboard/api-keys` | session | `keys:manage` |
| POST | `/dashboard/api-keys` (and `/api-keys/{id}/rotate`, proposal) | session | `keys:manage` |
| PATCH, DELETE | `/dashboard/api-keys/{keyId}` (PATCH: allowed offerings only) | session | `keys:manage` |
| GET | `/dashboard/widget/payment-links`, `/dashboard/widget/payment-links/{id}/sessions`, `/dashboard/widget/payment-link-methods` | session | `payments:read` |
| POST, PATCH | `/dashboard/widget/payment-links`, `PATCH /dashboard/widget/payment-links/{id}` `{ status }` | session | `payments:write` |
| GET | `/dashboard/widget/branding`, `/dashboard/widget/features`, `/dashboard/widget/onramp-sessions` | session | any |
| PUT | `/dashboard/widget/branding` | session | `settings:manage` |
| GET, POST | `/widget/sessions`, `/widget/sessions/{id}`, `/widget/onramp-sessions` | key (`WIDGET` scope) | `payments:write` |
| GET | `/dashboard/webhooks`, `/dashboard/webhooks/{publicId}` (delivery queue) | session | `webhooks:manage` |
| GET | `/dashboard/webhook-endpoints`, `/dashboard/webhook-endpoints/{id}`, `/dashboard/webhook-event-types` | session | `webhooks:manage` |
| POST | `/dashboard/webhook-endpoints`, `/dashboard/webhook-endpoints/{id}/rotate-secret` | session | `webhooks:manage` |
| PATCH, DELETE | `/dashboard/webhook-endpoints/{id}` | session | `webhooks:manage` |
| POST, PATCH | `/dashboard/webhook-endpoints/{id}/test`, `/dashboard/webhooks/{publicId}/retry` (proposals, not in the backend) | session | `webhooks:manage` |
| GET | `/logs/requests`, `/logs/requests/{id}`, `/logs/requests/stream`, `/events`, `/events/{id}` (proposals, not in the backend) | session | `logs:read` |
| GET | `/offerings` | key + session | any |
| GET | `/onboarding/checklist` | session | any |
| POST | `/onboarding/go-live` | session | `golive:request` |
| GET | `/team/members`, `/team/roles` | session | any |
| PATCH, DELETE | `/team/members/{id}` | session | `team:manage` |
| GET, POST | `/team/invites` | session | `team:manage` |
| POST, DELETE | `/team/invites/{id}/resend`, `/team/invites/{id}` | session | `team:manage` |
| GET | `/settings` | session | any |
| PATCH | `/settings` | session | `settings:manage` |
| GET, DELETE | `/sessions`, `/sessions/{id}` | session | own sessions |
| POST | `/sessions/revoke-others` | session | own sessions |
| POST | `/organization/close-request` | session | `settings:manage` |
| GET, POST | `/support/tickets`, `/support/tickets/{id}/messages` | session | `support:write` |
| GET | `/status` | none | |
| GET | `/search` | session | filtered by permission |
| GET | `/audit-log` | session | `team:manage` |
| POST | `/support/verify-code` | staff | support tooling only |

## 15. Open questions and proposals for sign-off

### 15.1 Open questions

1. **Metric definitions.** Which statuses count in the success rate (are `CANCELLED` and expired `PENDING` failures?), and how is gross volume converted across USD, USDC, USDT and AED (which rate, at what time)? The old portal's "64%" against "16 of 49" suggests the formulas disagree today.
2. **Roles.** Which roles and permissions does the backend support now? Is a custom role needed for operations staff (the sample data has `ops@` requesting payouts)?
3. **Test mode.** Is Test backed by separate keys and data on the API side, with simulated providers and issuers? The dashboard assumes it is.
4. **Developer payments in Live.** The role description says "test payments". Should Developers be blocked from creating Live payments?
5. **Issuer disconnect.** Should only Admins disconnect an issuer?
6. **Statement PDFs.** Who generates them, and are they legal documents?
7. **Retention.** How long are request logs, events, deliveries and the audit log kept?
8. **Payout threshold.** Is 1,000 per payout correct, and per currency or in USD equivalent? Is there a daily limit as well?
9. **2FA enforcement.** When the organization requires 2FA, can a member turn TOTP off, and do backup codes count as a second factor for `POST /auth/reauth`?
10. **Notifications retention.** How long are notifications kept, and are deletes soft (hidden per user) or hard?
11. **Partner API paths (round 12).** Which is canonical: the live guide's `/payments/options`, `/payments/{requestId}/cancel`, `/payments/payouts`, or this spec's `/offerings`, `/payments/cancel`, `/payouts`? See 8.23.
12. **Offering enforcement (round 12).** Offering limits on keys are recorded but not enforced yet; the dashboard says so next to the picker. When will the payment routes enforce them, and with which error?

### 15.2 Proposals that need backend sign-off

These are new or changed contracts the dashboard already relies on in the prototype. Each needs a yes, a change or a no from the backend team.

| # | Proposal | Section | Why the UI needs it |
| --- | --- | --- | --- |
| 1 | Flat filter parameters (`q`, `<field>_contains`, `_min`/`_max`, `_from`/`_to`, comma-separated options), replacing bracket operators | [4.2](#42-filters), [4.3](#43-column-filters) | Column filters on every table |
| 2 | `sort=<field>` and `sort=-<field>` on number and date columns | [4.4](#44-sorting) | Sort arrows on every table |
| 3 | `counts` per status and optional `facets` per options filter | [4.1](#41-cursor-pagination), [4.3](#43-column-filters) | Segment counts and checkbox counts |
| 4 | `GET /me/usage` with `level` and the 75% / 90% thresholds | [8.1](#81-current-user-and-auth) | Green, orange and red usage meter |
| 5 | Dashboard create flow: server-generated `requestId`, required `Idempotency-Key`, `paymentLink` in the response | [8.3](#83-payments) | Create payment pop-up |
| 6 | `GET /payments.csv` for small exports | [8.3](#83-payments) | Export CSV |
| 7 | `GET` and `PATCH /me/preferences` (theme `light`, `dark`, `system`) | [8.18](#818-user-preferences) | Settings → Appearance across devices |
| 8 | Notifications endpoints and object, including `usage.threshold` | [8.19](#819-notifications) | Bell, panel and Notifications page |
| 9 | `/me/2fa`, TOTP setup and verify, backup codes, support code, `/support/verify-code` | [8.20](#820-two-factor-and-one-time-passcodes) | One-time passcodes card |
| 10 | Rate limits per caller | [5.3](#53-rate-limits) | Values are a proposal |
| 11 | `GET /audit-log` and one-year retention | [13](#13-audit-log) | Suggested Security addition |
| 12 | `GET /api-keys/scopes`, or keep scopes in the frontend | [16](#16-replacing-the-sample-data) | Create key |
| 13 | `hasCard`, `expand=primaryCard` and `last4` search on `GET /cards/cardholders` | [8.2](#82-overview), [8.6](#86-cardholders-and-cards) | Overview cardholder panel |
| 14 | `POST /cards/{cardId}/details`, the `cards:reveal` permission, issuer secure display or pass-through | [8.6](#86-cardholders-and-cards) | Eye, Copy and card back on Overview |
| 15 | Payment link object, `usage` totals and `GET /payment-links/{id}/payments` | [8.21](#821-payment-links) | Payment links page and the receipt link section |
| 16 | API key rotate (`POST /api-keys/{keyId}/rotate`, same key ID, 24 h overlap) | [8.10](#810-api-keys) | Rotate secret in the key menu |
| 17 | API key rename (`label` on `PATCH /dashboard/api-keys/{keyId}`) | [8.10](#810-api-keys) | Rename in the key menu |
| 18 | Test and Live key environments (`pk_test_` / `pk_live_`, separate data) | [8.10](#810-api-keys), [6](#6-test-and-live-environments) | Live/Test filter, environment choice on Create |
| 19 | Per-key IP allowlist | [8.10](#810-api-keys) | IP allowlist on Create |
| 20 | Webhook "Send test event" (`POST /dashboard/webhook-endpoints/{id}/test`) | [8.11](#811-webhooks) | Deliveries tab of an endpoint |
| 21 | Partner retry of a dead letter: publish `PATCH /dashboard/webhooks/{publicId}/retry` (the portal calls it; only the staff route exists) | [8.11](#811-webhooks) | Retry delivery, `DEAD_LETTER` only |
| 22 | Duplicate-URL check on endpoints (removed from the prototype; not planned unless wanted) | [8.11](#811-webhooks) | None now |
| 23 | Event logs backend: `/logs/requests` (+ `/stream`) and `/events` | [8.12](#812-event-logs-and-request-logs) | The whole Event logs page |
| 24 | Delivery detail: duration, response body and attempt history | [8.11](#811-webhooks) | Delivery detail in the endpoint drawer |

## 16. Replacing the sample data

Each sample file sets part of `window.Portal.data`. Replace each one with calls to the endpoints below (see `docs/FRONTEND.md` for how). Field renames are listed where the prototype uses a shorter name. The payments, refunds, payouts, payment links and cards rows below were written before the handoff review; where they disagree with the objects in sections 8.2 to 8.8 and 8.21, those sections win.

| Sample file | `Portal.data` key | Endpoints | Field mapping (prototype → API) |
| --- | --- | --- | --- |
| `pages/js/overview-data.js` | `overview.ranges` | `GET /metrics/overview`, `GET /metrics/volume` | `total` → `volume.total`; `volumeDelta` → `volume.deltaPct`; `rate`, `rateDelta` → `successRate.rate`, `.deltaPts`; `paid`, `payments` → `successRate.paid`, `.payments`; `series[].value` (number) → `points[].value` (string) |
| | `overview.shares` | `GET /metrics/breakdown?by=route` and `by=currency` | `[name, share, colour]` → `{ key, share, value }`; the colour stays in the frontend |
| | `overview.payments` | `GET /payments?limit=7` | `id` → `requestId`, `ref` → `referenceId`, `date` → `createdAt` |
| `pages/js/data/cards.js` (on Overview) | `cards.cardholders`, `cards.cards` | `GET /cards/cardholders?hasCard=true&expand=primaryCard` | The panel's `details()` helper makes sample numbers from the card ID; replace it with `POST /cards/{cardId}/details` |
| `pages/js/data/payments.js` | `payments` | `GET /payments`, `GET /payments/{requestId}` | `id` → `requestId`; `ref` → `referenceId`; `offering` → `offeringId`; `providerRef` → `providerReference`; `failure` → `failureReason`; `customer` (string) → `customer.email`; `created` → `createdAt`; `events[]` → `timeline[]` (`time` → `at`, `desc` → `description`); `webhooks[].code` → `httpStatus`; status lowercased |
| `pages/js/data/refunds.js` | `refunds`, `refundReasons` | `GET /refunds`, `GET /refunds/{id}`; reasons are a fixed enum | `id` → `refundId`; `paymentId` → `requestId`; `paidAmount` → `paymentAmount`; `failure` → `failureReason`; `completedAt` unchanged |
| `pages/js/data/payouts.js` | `payouts` | `GET /payouts`, `GET /payouts/{id}` | `id` → `payoutId`; `ref` → `reference`; `fee` → `networkFee`; `failure` → `failureReason` |
| | `payoutConfig` | `GET /payouts/config`, `GET /balances` | `MIN_AMOUNT` → `minAmount`; `APPROVAL_THRESHOLD` → `approvalThreshold`; `balances` map → list of `{ currency, available }` |
| `pages/js/data/cards.js` | `cards.issuers` | `GET /cards/issuers` | `lastWebhook` → `lastWebhookAt`; status uppercase |
| | `cards.cardholders` | `GET /cards/cardholders`, `GET /cards/cardholders/{id}` | `id` → `cardholderId`; `first`, `last` → `firstName`, `lastName`; `events` → `timeline` |
| | `cards.cards` | `GET /cards?cardholderId=` | `id` → `cardId`; `limit` → `spendingLimit` |
| | `cards.orders` | `GET /cards/orders`, `GET /cards/orders/{id}` | `id` → `cardOrderId`; `limit` → `spendingLimit`; `tracking` → `trackingNumber`; `failure` → `failureReason`; `shipping.postal` → `shipping.postalCode` |
| | `cards.webhooks` | `GET /cards/webhook-health` | `last` → `lastAt` |
| | `cards.countries`, `networkOf` | None (frontend constants) | |
| `pages/js/data/developers.js` | `offerings` | `GET /offerings` | List of IDs → objects with `offeringId` |
| | `apiKeys` | `GET /dashboard/api-keys` | `id` → `keyId`; `offerings` → `allowedOfferings` (`[]` → `null`); scopes upper-case; `created` → `createdAt`; `lastUsed` → `lastUsedAt`; `env` and `ips` are proposals |
| | `webhookEndpoints` | `GET /dashboard/webhook-endpoints` | Same field names as the API. No secret, ever |
| | `webhookDeliveries` | `GET /dashboard/webhooks` | Same field names as the API; `eventId`, `objectId`, `payload` and `durationMs` are prototype-only |
| | `webhookEvents` (`{ group: { area, types, sensitive? } }`), `expandWebhookEvents` | `GET /dashboard/webhook-event-types` (`{ groups, eventTypes }`) | `area` and `sensitive` stay in the frontend |
| | `events` | `GET /events` | `created` → `createdAt`; `delivered`, `total` → `deliveries.delivered`, `.total` |
| | `apiRequests`, `simulateRequest` | `GET /logs/requests`, `GET /logs/requests/stream` | `duration` → `durationMs`; `keyId` arrives masked |
| `pages/js/data/payment-links.js` | `paymentLinks`, `paymentLinkWays`, `paymentLinkUsage`, `paymentLinkFor` | `GET /payment-links`, `GET /payment-links/{id}/payments`; `paymentLinkFor(requestId)` → `metadata.paymentLink` on the payment | `id` → `linkId`; `mode` `fixed`/`customer` → `amountMode`; `way` → `paymentWay` (uppercase); usage computed by the server |
| `pages/js/data/checkout.js` | `checkout.design`, `checkout.features`, `checkout.onrampSessions` | `GET /checkout/design`, `GET /checkout/features`, `GET /widget/onramp-sessions` | `THEMES`, `CORNERS`, `ACCENTS`, `CARD_PAGES` stay in the frontend; `created` → `createdAt` |
| `pages/js/data/reports.js` | `reports.exports` | `GET /reports/exports` | `id` → `exportId`; `created` → `createdAt`; row counts come from `rowCount`, not from counting sample rows |
| | `reports.statements` | `GET /reports/statements` | Unchanged apart from uppercase status |
| | `reports.batches` | `GET /reports/settlements` | `id` → `batchId`; `items[].paymentId` → `requestId`; `items[].ref` → `referenceId`; `kind` becomes an uppercase code |
| | `reports.cardOrders` | `GET /cards/orders` (or an export of type `CARD_ORDERS`) | This list is a separate stand-in; drop it |
| `pages/js/data/support.js` | `support.tickets` | `GET /support/tickets` | `id` → `ticketId`; `updated` → `updatedAt`; `thread[].time` → `at` |
| | `support.status` | `GET /status` | |
| `pages/js/data/team.js` | `team.members` | `GET /team/members` | `id` → `userId`; `lastActive` → `lastActiveAt` |
| | `team.invites` | `GET /team/invites` | `id` → `inviteId`; `sent` → `sentAt` |
| | `team.sessions` | `GET /sessions` | `id` → `sessionId`; `lastActive` → `lastActiveAt` |

Data that is hard-coded in page scripts rather than data files also moves to the API:

| Page script | Hard-coded data | Endpoint |
| --- | --- | --- |
| `pages/js/create-payment.js` | `OFFERINGS` (labels, minimums, currencies) | `GET /offerings` |
| `pages/js/docs.js` | `STEPS`, `OFFERINGS` | `GET /onboarding/checklist`, `GET /offerings` |
| `pages/js/team.js` | `ROLES`, `MATRIX` | `GET /team/roles` |
| `pages/js/api-keys.js` | `SCOPES` | Keep in the frontend, or add `GET /api-keys/scopes` |
| `pages/js/layout.js` | User email, usage meter (18.6k of 20.0k) | `GET /me`, `GET /me/usage` |
| `pages/js/notifications.js` | `NOTIFICATIONS`, read state in `localStorage` | `GET /notifications`, `GET /notifications/unread-count`, the read and delete calls |
| `pages/js/settings-otp.js` | Secret, backup codes and support code made in the browser | `/me/2fa/*`, `POST /me/support-code` |
| `design-system/js/theme.js` | Theme preference in `localStorage` | `GET`, `PATCH /me/preferences` (optional) |
| `pages/settings.html` | Form values | `GET /settings` |
| Each page | `Portal.searchIndex` rows | `GET /search` |
