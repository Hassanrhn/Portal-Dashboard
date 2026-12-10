# Last version design

Screenshots of the previous Partner Portal (portal-dev), captured November 2026, kept as the baseline for the Portal redesign. See [PROJECT_DESCRIPTION.md](../PROJECT_DESCRIPTION.md) for the design review.

| # | Page | Screenshot |
| --- | --- | --- |
| 1 | Login | ![Login](01-login.png) |
| 2 | Merchant overview | ![Overview](02-overview.png) |
| 3 | Transactions | ![Transactions](03-transactions.png) |
| 4 | Transaction receipt (status lookup) | ![Receipt](04-transaction-receipt.png) |
| 5 | Payment sandbox | ![Sandbox](05-payment-sandbox.png) |
| 6 | Card program — Axys cards | ![Axys](06-card-program-axys.png) |
| 7 | Card program — Hypercard | ![Hypercard](07-card-program-hypercard.png) |
| 8 | Card program — Interlace | ![Interlace](08-card-program-interlace.png) |
| 9 | Webhooks | ![Webhooks](09-webhooks.png) |
| 10 | API documentation | ![API docs](10-api-documentation.png) |
| 11 | Developer settings | ![Developer settings](11-developer-settings.png) |

## December 2026 update

A newer capture of the old Partner Portal, December 2026, in [`2026-12-update/`](2026-12-update/). It adds pages the November set did not have: Checkout design, Payment links, receipts with the payment link and customer, the webhook endpoint editor with event subscriptions, the delivery queue, Developer settings with the key pop-ups, and the API documentation tabs (ForumPay, Cards and orders, Interlace cards, Widget). Round 12 of the redesign used these screenshots as the reference for what the live portal has: everything they show that the prototype lacked was rebuilt in the design system (see `docs/DESIGN-PROCESS.md`, Round 12). The Payment sandbox (2), the card program B2B screens (13 to 15) and the local API key override (28) were intentionally not rebuilt. The images themselves stay old design data.

| # | Page | Screenshot |
| --- | --- | --- |
| 1 | Merchant overview, with the "Make the checkout yours" banner | ![Merchant overview, with the "Make the checkout yours" banner](2026-12-update/01-overview.png) |
| 2 | Payment sandbox | ![Payment sandbox](2026-12-update/02-payment-sandbox.png) |
| 3 | Transactions | ![Transactions](2026-12-update/03-transactions.png) |
| 4 | Receipt: cancelled | ![Receipt: cancelled](2026-12-update/04-receipt-cancelled.png) |
| 5 | Receipt: paid | ![Receipt: paid](2026-12-update/05-receipt-paid.png) |
| 6 | Receipt: failed, with payment link | ![Receipt: failed, with payment link](2026-12-update/06-receipt-failed-with-payment-link.png) |
| 7 | Receipt: payment link and customer card | ![Receipt: payment link and customer card](2026-12-update/07-receipt-payment-link-and-customer.png) |
| 8 | Checkout design: crypto for buyers without crypto | ![Checkout design: crypto for buyers without crypto](2026-12-update/08-checkout-design-crypto-for-buyers.png) |
| 9 | Checkout design: theme, corners, brand, live preview | ![Checkout design: theme, corners, brand, live preview](2026-12-update/09-checkout-design-theme-corners-brand-preview.png) |
| 10 | Checkout design: card payment page and links | ![Checkout design: card payment page and links](2026-12-update/10-checkout-design-card-page-and-links.png) |
| 11 | Payment links | ![Payment links](2026-12-update/11-payment-links.png) |
| 12 | Payment links: payments expanded | ![Payment links: payments expanded](2026-12-update/12-payment-links-payments-expanded.png) |
| 13 | Card program — Axys cards | ![Card program — Axys cards](2026-12-update/13-card-program-axys.png) |
| 14 | Card program — Hypercard | ![Card program — Hypercard](2026-12-update/14-card-program-hypercard.png) |
| 15 | Card program — Interlace | ![Card program — Interlace](2026-12-update/15-card-program-interlace.png) |
| 16 | Webhooks: endpoints and delivery queue | ![Webhooks: endpoints and delivery queue](2026-12-update/16-webhooks-endpoints-and-queue.png) |
| 17 | Webhooks: edit endpoint | ![Webhooks: edit endpoint](2026-12-update/17-webhooks-edit-endpoint.png) |
| 18 | Webhooks: edit endpoint, event list | ![Webhooks: edit endpoint, event list](2026-12-update/18-webhooks-edit-endpoint-events.png) |
| 19 | Webhooks: delivery queue | ![Webhooks: delivery queue](2026-12-update/19-webhooks-delivery-queue.png) |
| 20 | API documentation — ForumPay payments | ![API documentation — ForumPay payments](2026-12-update/20-api-documentation-forumpay.png) |
| 21 | API documentation — offerings fields and pricing a quote | ![API documentation — offerings fields and pricing a quote](2026-12-update/21-api-docs-offerings-and-quote.png) |
| 22 | API documentation — the three ForumPay options and payment link | ![API documentation — the three ForumPay options and payment link](2026-12-update/22-api-docs-forumpay-options.png) |
| 23 | API documentation — direct crypto payment and create errors | ![API documentation — direct crypto payment and create errors](2026-12-update/23-api-docs-direct-crypto-payment.png) |
| 24 | API documentation — follow a payment, cancel an unpaid deposit | ![API documentation — follow a payment, cancel an unpaid deposit](2026-12-update/24-api-docs-follow-and-cancel.png) |
| 25 | API documentation — send a withdrawal | ![API documentation — send a withdrawal](2026-12-update/25-api-docs-withdrawal.png) |
| 26 | API documentation — fees, errors and retries | ![API documentation — fees, errors and retries](2026-12-update/26-api-docs-fees-and-errors.png) |
| 27 | API documentation — checklist before going live | ![API documentation — checklist before going live](2026-12-update/27-api-docs-go-live-checklist.png) |
| 28 | Developer settings | ![Developer settings](2026-12-update/28-developer-settings.png) |
| 29 | Developer settings — API key generated (key redacted) | ![Developer settings — API key generated (key redacted)](2026-12-update/29-developer-settings-api-key-generated.png) |
| 30 | Developer settings — edit allowed offerings | ![Developer settings — edit allowed offerings](2026-12-update/30-developer-settings-edit-allowed-offerings.png) |

The API key in screenshot 29 is covered before saving, so no secret is stored in the repository.
