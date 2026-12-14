/*
 * Sample payment links (round 12). Shared by Payment links, the Transactions drawer
 * ("Payment link & customer") and Overview. Replace with:
 *   GET /dashboard/widget/payment-links                     → { links: [...] } (stats, uses, createdAt, disabledAt)
 *   POST /dashboard/widget/payment-links                    → create
 *   PATCH /dashboard/widget/payment-links/{id}              → { status: 'ACTIVE' | 'DISABLED' }
 *   GET /dashboard/widget/payment-links/{id}/sessions       → { link, sessions: [...] } (checkout sessions, paymentRequestId)
 *   GET /dashboard/widget/payment-link-methods?currency=    → { currency, enabled, methods: [{ id, label }] }
 * Link status: active / disabled. Session status (WidgetSessionStatus): created, pending, paid, failed, expired,
 * cancelled, paid_late. PAID_LATE counts as paid. A session's paymentRequestId joins it to a transaction.
 */
(function () {
  'use strict';

  const BASE = 'https://pay-api.the-block.com/l/';
  /* Ways of paying per currency (GET /dashboard/widget/payment-link-methods). enabled:false when checkout is off for it. */
  const FP_CRYPTO = (cur) => ({ id: `FORUMPAY.PAYMENT_LINK.CRYPTOCURRENCY.PAYIN|${cur}|`, label: 'Pay with crypto', min: '1.00' });
  const FP_CARD = (cur) => ({ id: `FORUMPAY.PAYMENT_LINK.FIAT_CURRENCY.PAYIN|${cur}|`, label: 'Pay by card', min: '15.00' });
  const METHODS = {
    USD: [{ id: 'GUIDED', label: 'Card, then USDC' }, { id: 'CARD', label: 'Card' }, FP_CRYPTO('USD'), FP_CARD('USD')],
    EUR: [FP_CRYPTO('EUR'), FP_CARD('EUR')],
  };
  function methodsFor(currency) {
    const methods = METHODS[currency] || [];
    return { currency, enabled: methods.length > 0, methods };
  }
  const method = (currency, id) => METHODS[currency].find((m) => m.id === id || m.id.startsWith(id));

  /* One checkout session opened through a link. attempt = the n in its referenceId (link-…-n). */
  function session(link, [paymentRequestId, email, name, amount, status, createdAt, attempt]) {
    return {
      referenceId: `link-${link.id.slice(4)}-${attempt}`, paymentRequestId, customer: { name, email }, amount, currency: link.currency, status, createdAt, attempt,
    };
  }

  const raw = [
    {
      id: 'plk_7f21c0a9e4', title: 'Invoice 1001', description: 'Website redesign, first milestone', amount: '25.00', currency: 'USD', customerSetsAmount: false, method: 'CARD',
      status: 'active', createdAt: '2026-11-24T09:12:40Z', token: '7f21c0a9e4b14d6fa2e0c71b55d9a3e1.0b6d9e3f2a7c41f5b8e6d0c9a1f3e7b2',
      sessions: [
        ['req_8f3a91c2e7', 'ava@example.com', 'Ava Thompson', '25.00', 'paid', '2026-11-27T10:39:51Z', 3],
        [null, 'ava@example.com', 'Ava Thompson', '25.00', 'expired', '2026-11-27T10:02:13Z', 2],
        [null, 'mia@example.com', null, '25.00', 'paid_late', '2026-11-25T15:44:02Z', 1],
      ],
    },
    {
      id: 'plk_6500d7f625', title: 'Smoke test card then USDC', description: '', amount: '20.00', currency: 'USD', customerSetsAmount: false, method: 'GUIDED',
      status: 'active', createdAt: '2026-11-26T13:40:02Z', token: '6500d7f625344296a837e1c0b9d4f2a8.9c3e7b1d5a2f48c6e0b9d7a3f1c5e2b4',
      sessions: [[null, 'card.buyer@example.com', null, '20.00', 'created', '2026-11-26T13:41:11Z', 1]],
    },
    {
      id: 'plk_16c0694518', title: 'Smoke test card default', description: '', amount: '20.00', currency: 'USD', customerSetsAmount: false, method: 'CARD',
      status: 'active', createdAt: '2026-11-26T13:34:48Z', token: '16c0694518fa7a02f7704099a90b69b9.f4bbec05e7f0bdaf8ec9bd499b808d4ba3d0fed69e6ecae3',
      sessions: [
        [null, 'pocket@example.com', null, '20.00', 'failed', '2026-11-26T13:39:35Z', 2],
        [null, 'pocket@example.com', null, '20.00', 'cancelled', '2026-11-26T13:36:10Z', 1],
      ],
    },
    {
      id: 'plk_d2048b7e51', title: 'Annual plan', description: 'One year of the Pro plan', amount: '60.00', currency: 'USD', customerSetsAmount: false, method: 'CARD',
      status: 'active', createdAt: '2026-11-22T12:00:00Z', token: 'd2048b7e51c94a3e8f7d6b5a4c3e2f1d.7a9c1e3b5d7f9a1c3e5b7d9f1a3c5e7b',
      sessions: [['req_5d4410ee09', 'liam@example.com', null, '60.00', 'failed', '2026-11-26T18:29:40Z', 1]],
    },
    {
      id: 'plk_a93e10b2c7', title: 'Consulting retainer', description: 'Pay any amount towards the December retainer', amount: null, currency: 'USD', customerSetsAmount: true, minAmount: '20.00', maxAmount: '500.00', method: 'FORUMPAY.PAYMENT_LINK.CRYPTOCURRENCY',
      status: 'active', createdAt: '2026-11-20T08:05:00Z', token: 'a93e10b2c7d84e5f9a1b3c6d8e0f2a4b.5e7c9a1b3d5f7e9c1a3b5d7f9e1c3a5b',
      sessions: [
        ['req_77b0d415aa', 'noah@example.com', 'Noah Kim', '40.00', 'pending', '2026-11-27T10:16:44Z', 2],
        [null, 'liam@example.com', 'Liam Ortiz', '150.00', 'paid', '2026-11-21T17:30:00Z', 1],
      ],
    },
    {
      id: 'plk_e81b4c0f37', title: 'Workshop seat (EU)', description: 'One seat, Berlin workshop', amount: '120.00', currency: 'EUR', customerSetsAmount: false, method: 'FORUMPAY.PAYMENT_LINK.FIAT_CURRENCY',
      status: 'active', createdAt: '2026-11-18T10:00:00Z', token: 'e81b4c0f37a94d2b8c6e0f1a3b5d7c9e.1f3a5c7e9b1d3f5a7c9e1b3d5f7a9c1e',
      sessions: [[null, 'ines@example.com', 'Ines Vidal', '120.00', 'paid', '2026-11-19T09:12:00Z', 1]],
    },
    {
      id: 'plk_3c55e8d014', title: 'Black Friday bundle', description: '', amount: '49.00', currency: 'USD', customerSetsAmount: false, method: 'GUIDED',
      status: 'disabled', createdAt: '2026-11-10T07:00:00Z', disabledAt: '2026-11-15T07:00:00Z', token: '3c55e8d014a64b2f8e1d0c9b7a5f3e1d.2b4d6f8a0c2e4b6d8f0a2c4e6b8d0f2a',
      sessions: [
        [null, 'zara@example.com', 'Zara Ali', '49.00', 'paid', '2026-11-12T19:05:00Z', 1],
        [null, 'lena@example.com', null, '49.00', 'paid', '2026-11-11T09:44:00Z', 1],
      ],
    },
  ];

  const isPaid = (s) => s.status === 'paid' || s.status === 'paid_late';
  /** stats as the API returns them: opened, paid (PAID and PAID_LATE) and paidTotal. */
  function stats(link) {
    const paid = link.sessions.filter(isPaid);
    return { opened: link.sessions.length, paid: paid.length, paidTotal: paid.reduce((sum, s) => sum + Number(s.amount), 0).toFixed(2) };
  }

  const links = raw.map(({ token, sessions, method: m, ...rest }) => {
    const link = {
      minAmount: null, maxAmount: null, disabledAt: null, ...rest,
      description: rest.description || null, method: (({ id, label }) => ({ id, label }))(method(rest.currency, m)), url: `${BASE}${token}`,
    };
    link.sessions = sessions.map((row) => session(link, row));
    link.uses = link.sessions.length;
    link.stats = stats(link);
    return link;
  });

  /** "25.00 USD", or "Customer types it (USD, 20.00 to 500.00)". */
  function amountText(link) {
    if (!link.customerSetsAmount) return `${Number(link.amount).toFixed(2)} ${link.currency}`;
    const range = link.minAmount && link.maxAmount ? `${link.minAmount} to ${link.maxAmount}` : link.minAmount ? `at least ${link.minAmount}` : link.maxAmount ? `up to ${link.maxAmount}` : '';
    return `Customer types it (${link.currency}${range ? `, ${range}` : ''})`;
  }

  /** The link (and the checkout session) a transaction was made through, or null. */
  function forPayment(requestId) {
    for (const link of links) {
      const payment = link.sessions.find((s) => s.paymentRequestId === requestId);
      if (payment) return { link, payment };
    }
    return null;
  }

  window.Portal.data = Object.assign(window.Portal.data || {}, {
    paymentLinks: links,
    paymentLinkMethods: methodsFor,
    paymentLinkStats: stats,
    paymentLinkAmount: amountText,
    paymentLinkFor: forPayment,
  });
})();
