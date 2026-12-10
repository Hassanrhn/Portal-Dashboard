/*
 * Sample payment links (round 12). Shared by Payment links, the Transactions drawer
 * ("Payment link & customer") and Overview. Replace with GET /payment-links and
 * GET /payment-links/{id}/payments. A payment made through a link carries
 * metadata.paymentLink = link id, so requestId joins a link payment to a transaction.
 */
(function () {
  'use strict';

  const BASE = 'https://pay-api.the-block.com/l/';
  /* Ways of paying. "choose" shows every way switched on for the account. */
  const WAYS = {
    choose: { label: 'Customer chooses', short: 'Customer chooses' },
    card: { label: 'Card', short: 'Card' },
    card_usdc: { label: 'Card, then USDC', short: 'Card, then USDC' },
    forumpay: { label: 'Crypto (ForumPay)', short: 'Crypto' },
    bank: { label: 'Local bank transfer', short: 'Bank transfer' },
  };

  const links = [
    {
      id: 'plk_7f21c0a9e4', title: 'Invoice 1001', description: 'Website redesign, first milestone', amount: '25.00', currency: 'USD', amountMode: 'fixed', way: 'choose',
      status: 'active', created: '2026-11-24T09:12:40Z',
      url: `${BASE}7f21c0a9e4b14d6fa2e0c71b55d9a3e1.0b6d9e3f2a7c41f5b8e6d0c9a1f3e7b2`,
      payments: [
        { requestId: 'req_8f3a91c2e7', reference: 'link-7f21c0a9e4-4', customer: 'ava@example.com', name: 'Ava Thompson', amount: '25.00', currency: 'USD', status: 'paid', opened: '2026-11-27T10:39:51Z', try: 2 },
        { requestId: null, reference: 'link-7f21c0a9e4-3', customer: 'ava@example.com', name: 'Ava Thompson', amount: '25.00', currency: 'USD', status: 'expired', opened: '2026-11-27T10:02:13Z', try: 1 },
        { requestId: null, reference: 'link-7f21c0a9e4-2', customer: 'mia@example.com', name: null, amount: '25.00', currency: 'USD', status: 'paid', opened: '2026-11-25T15:44:02Z', try: 1 },
        { requestId: null, reference: 'link-7f21c0a9e4-1', customer: 'omar@example.com', name: 'Omar Haddad', amount: '25.00', currency: 'USD', status: 'paid', opened: '2026-11-24T11:20:30Z', try: 1 },
      ],
    },
    {
      id: 'plk_6500d7f625', title: 'Smoke test card then USDC', description: '', amount: '20.00', currency: 'USD', amountMode: 'fixed', way: 'card_usdc',
      status: 'active', created: '2026-11-26T13:40:02Z',
      url: `${BASE}6500d7f625344296a837e1c0b9d4f2a8.9c3e7b1d5a2f48c6e0b9d7a3f1c5e2b4`,
      payments: [
        { requestId: null, reference: 'link-6500d7f625344296a837-1', customer: 'card.buyer@example.com', name: null, amount: '20.00', currency: 'USD', status: 'created', opened: '2026-11-26T13:41:11Z', try: 1 },
      ],
    },
    {
      id: 'plk_16c0694518', title: 'Smoke test card default', description: '', amount: '20.00', currency: 'USD', amountMode: 'fixed', way: 'card',
      status: 'active', created: '2026-11-26T13:34:48Z',
      url: `${BASE}16c0694518fa7a02f7704099a90b69b9.f4bbec05e7f0bdaf8ec9bd499b808d4ba3d0fed69e6ecae3`,
      payments: [
        { requestId: null, reference: 'link-16c0694518fa7a02f770-2', customer: 'pocket@example.com', name: null, amount: '20.00', currency: 'USD', status: 'failed', opened: '2026-11-26T13:39:35Z', try: 2 },
        { requestId: null, reference: 'link-16c0694518fa7a02f770-1', customer: 'pocket@example.com', name: null, amount: '20.00', currency: 'USD', status: 'cancelled', opened: '2026-11-26T13:36:10Z', try: 1 },
      ],
    },
    {
      id: 'plk_d2048b7e51', title: 'Annual plan', description: 'One year of the Pro plan', amount: '60.00', currency: 'USD', amountMode: 'fixed', way: 'card',
      status: 'active', created: '2026-11-22T12:00:00Z',
      url: `${BASE}d2048b7e51c94a3e8f7d6b5a4c3e2f1d.7a9c1e3b5d7f9a1c3e5b7d9f1a3c5e7b`,
      payments: [
        { requestId: 'req_5d4410ee09', reference: 'link-d2048b7e51c94a3e8f7d-1', customer: 'liam@example.com', name: null, amount: '60.00', currency: 'USD', status: 'failed', opened: '2026-11-26T18:29:40Z', try: 1 },
      ],
    },
    {
      id: 'plk_a93e10b2c7', title: 'Consulting retainer', description: 'Pay any amount towards the December retainer', amount: null, currency: 'USDT', amountMode: 'customer', way: 'forumpay',
      status: 'active', created: '2026-11-20T08:05:00Z',
      url: `${BASE}a93e10b2c7d84e5f9a1b3c6d8e0f2a4b.5e7c9a1b3d5f7e9c1a3b5d7f9e1c3a5b`,
      payments: [
        { requestId: 'req_77b0d415aa', reference: 'link-a93e10b2c7d84e5f9a1b-2', customer: 'noah@example.com', name: 'Noah Kim', amount: '40.00', currency: 'USDT', status: 'pending', opened: '2026-11-27T10:16:44Z', try: 1 },
        { requestId: null, reference: 'link-a93e10b2c7d84e5f9a1b-1', customer: 'liam@example.com', name: 'Liam Ortiz', amount: '150.00', currency: 'USDT', status: 'paid', opened: '2026-11-21T17:30:00Z', try: 1 },
      ],
    },
    {
      id: 'plk_3c55e8d014', title: 'Black Friday bundle', description: '', amount: '49.00', currency: 'USD', amountMode: 'fixed', way: 'choose',
      status: 'off', created: '2026-11-10T07:00:00Z',
      url: `${BASE}3c55e8d014a64b2f8e1d0c9b7a5f3e1d.2b4d6f8a0c2e4b6d8f0a2c4e6b8d0f2a`,
      payments: [
        { requestId: null, reference: 'link-3c55e8d014a64b2f8e1d-2', customer: 'zara@example.com', name: 'Zara Ali', amount: '49.00', currency: 'USD', status: 'paid', opened: '2026-11-12T19:05:00Z', try: 1 },
        { requestId: null, reference: 'link-3c55e8d014a64b2f8e1d-1', customer: 'lena@example.com', name: null, amount: '49.00', currency: 'USD', status: 'paid', opened: '2026-11-11T09:44:00Z', try: 1 },
      ],
    },
  ];

  /** "n paid of m opened" and the amount received, per currency. */
  function usage(link) {
    const paid = link.payments.filter((p) => p.status === 'paid');
    const received = paid.reduce((sum, p) => sum + Number(p.amount), 0).toFixed(2);
    return { paid: paid.length, opened: link.payments.length, received };
  }

  /** The link (and the link payment) a transaction was made through, or null. */
  function forPayment(requestId) {
    for (const link of links) {
      const payment = link.payments.find((p) => p.requestId === requestId);
      if (payment) return { link, payment };
    }
    return null;
  }

  window.Portal.data = Object.assign(window.Portal.data || {}, {
    paymentLinks: links,
    paymentLinkWays: WAYS,
    paymentLinkUsage: usage,
    paymentLinkFor: forPayment,
  });
})();
