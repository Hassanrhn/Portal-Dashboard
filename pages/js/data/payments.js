/*
 * Sample payments shared by Transactions, Refunds, Reports and search.
 * Deterministic so every reviewer sees the same data. Replace with GET /dashboard/payments (list)
 * and GET /dashboard/payments/{requestId} (detail). Field names follow the API:
 *   requestId (id), referenceId (ref), offeringId (offering), gatewayKey, method, amount, currency, chain,
 *   forwarding, status, checkoutReturnUrl, createdAt (created), completedAt, next[] (PENDING only).
 * `route` is only the display label of gatewayKey. fee, net, customer and providerRef are NOT returned by the
 * API (proposal, needs backend; see docs/API.md). There is no per-payment failure text in the API.
 * Statuses: pending, paid, failed, rejected, cancelled, error, refunded, partially_refunded (PaymentStatus, lower case).
 */
(function () {
  'use strict';

  const GATEWAYS = { CROSSMINT: 'Crossmint', FORUMPAY: 'ForumPay', BLOCKCHAIN_RAIL: 'Blockchain rail', MLT: 'MLT', SUNPAY: 'SunPay' };
  const METHODS = { FIAT_CARD: 'Card', DIRECT_DEBIT: 'Direct debit', CRYPTO: 'Crypto', LOCAL: 'Local payment', POS: 'Point of sale', BANK_TRANSFER: 'Bank transfer' };
  const CHAINS = { TRON: 'Tron', ETHEREUM: 'Ethereum', POLYGON: 'Polygon' };
  /* Pay-in products, as GET /payments/options lists them. `related` holds the other actions on the same
     product (REFUND, CANCEL); an absent key means the provider does not offer it. The blockchain rail's
     offering id is not published in the handoff, so those rows carry offeringId null. */
  const OFFERINGS = {
    crossmint: { gatewayKey: 'CROSSMINT', offering: 'CROSSMINT.ONRAMP.EXTERNAL_WALLET.PAYIN', method: 'FIAT_CARD', currencies: ['USD'], next: 'REDIRECT', related: {} },
    fp_link: { gatewayKey: 'FORUMPAY', offering: 'FORUMPAY.PAYMENT_LINK.CRYPTOCURRENCY.PAYIN', method: 'CRYPTO', currencies: ['USD', 'EUR'], min: 1, next: 'REDIRECT', related: {} },
    fp_card: { gatewayKey: 'FORUMPAY', offering: 'FORUMPAY.PAYMENT_LINK.FIAT_CURRENCY.PAYIN', method: 'FIAT_CARD', currencies: ['USD', 'EUR'], min: 15, next: 'REDIRECT', related: {} },
    fp_direct: { gatewayKey: 'FORUMPAY', offering: 'FORUMPAY.PAYMENT_API.START_PAYMENT.PAYIN', method: 'CRYPTO', currencies: ['USD', 'EUR'], min: 5, chains: ['TRON', 'ETHEREUM', 'POLYGON'], next: 'DISPLAY_ADDRESS', related: { QUERY: 'FORUMPAY.PAYMENT_API.START_PAYMENT.QUERY', CANCEL: 'FORUMPAY.PAYMENT_API.START_PAYMENT.CANCEL' } },
    sunpay: { gatewayKey: 'SUNPAY', offering: 'SUNPAY.CARD_ACQUIRING.NON_KYC_CHECKOUT.PAYIN', method: 'FIAT_CARD', currencies: ['AED'], next: 'REDIRECT', related: { REFUND: 'SUNPAY.CARD_ACQUIRING.NON_KYC_CHECKOUT.REFUND' } },
    rail: { gatewayKey: 'BLOCKCHAIN_RAIL', offering: null, method: 'CRYPTO', currencies: ['USDC', 'USDT'], chains: ['TRON', 'ETHEREUM', 'POLYGON'], next: 'DISPLAY_ADDRESS', related: {} },
  };
  const NETWORK_FEE = { TRON: 1, ETHEREUM: 1.8, POLYGON: 0.05 };
  const NAMES = ['ava', 'noah', 'mia', 'liam', 'zara', 'omar', 'lena', 'ravi', 'sara', 'theo', 'yuki', 'ines'];

  function seeded(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; }
  const rand = seeded(4242);
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const hex = (n) => Array.from({ length: n }, () => Math.floor(rand() * 16).toString(16)).join('');

  // The first seven match the Overview "Recent payments" table exactly; the next five pin one of each other status.
  const fixed = [
    ['req_8f3a91c2e7', 'ORD-10492', 'crossmint', 'paid', '25.00', 'USD', '2026-11-27T10:42:00Z'],
    ['req_77b0d415aa', 'ORD-10491', 'fp_link', 'pending', '40.00', 'USD', '2026-11-27T10:18:00Z'],
    ['req_c19e2f0b63', 'ORD-10490', 'rail', 'paid', '12.50', 'USDC', '2026-11-27T09:55:00Z'],
    ['req_5d4410ee09', 'ORD-10489', 'crossmint', 'failed', '60.00', 'USD', '2026-11-26T18:31:00Z'],
    ['req_2ab9c3d871', 'ORD-10488', 'fp_direct', 'cancelled', '18.00', 'USD', '2026-11-26T16:07:00Z'],
    ['req_e04b7a19c5', 'ORD-10487', 'crossmint', 'paid', '32.75', 'USD', '2026-11-26T11:20:00Z'],
    ['req_91fd02c6b8', 'ORD-10486', 'rail', 'failed', '9.99', 'USDC', '2026-11-25T21:02:00Z'],
    ['req_4c7e2a90d1', 'ORD-10485', 'fp_direct', 'pending', '30.00', 'USD', '2026-11-25T19:40:00Z'],
    ['req_b2913fe6a0', 'ORD-10484', 'sunpay', 'partially_refunded', '150.00', 'AED', '2026-11-25T16:12:00Z'],
    ['req_0e6d51ac73', 'ORD-10483', 'crossmint', 'rejected', '45.00', 'USD', '2026-11-25T14:05:00Z'],
    ['req_d8a03b47f2', 'ORD-10482', 'fp_link', 'error', '22.00', 'EUR', '2026-11-25T11:48:00Z'],
    ['req_61f9c0de85', 'ORD-10481', 'sunpay', 'refunded', '90.00', 'AED', '2026-11-25T09:30:00Z'],
  ];

  function nextFor(o, p) {
    if (p.status !== 'pending') return [];
    if (o.next === 'REDIRECT') {
      return [{ type: 'REDIRECT', url: o.gatewayKey === 'FORUMPAY' ? `https://widget.forumpay.com/pay/order?id=${hex(16)}` : `https://pay-api.the-block.com/c/${hex(24)}` }];
    }
    return [{ type: 'DISPLAY_ADDRESS', address: p.chain === 'TRON' ? `T${hex(33)}` : `0x${hex(40)}`, chain: p.chain, chainName: CHAINS[p.chain], amount: (Number(p.amount) + NETWORK_FEE[p.chain]).toFixed(2) }];
  }

  function build([id, ref, key, status, amount, currency, created], index) {
    const o = OFFERINGS[key];
    const route = GATEWAYS[o.gatewayKey];
    const card = o.method === 'FIAT_CARD';
    const fee = (Number(amount) * (card ? 0.029 : 0.01) + (card ? 0.3 : 0)).toFixed(2);
    const t = new Date(created).getTime();
    const at = (mins) => new Date(t + mins * 60000).toISOString();
    const chain = o.chains ? o.chains[index % o.chains.length] : null;
    const events = [{ title: 'Payment created', desc: 'POST /payments accepted', time: created, tone: '' }];
    events.push({ title: `Sent to ${route}`, desc: o.next === 'REDIRECT' ? 'Customer sent to the hosted payment page' : `Deposit address issued on ${CHAINS[chain]}`, time: at(1), tone: '' });
    const done = { paid: 4, refunded: 4, partially_refunded: 4, failed: 6, rejected: 3, error: 7, cancelled: 9 }[status];
    if (['paid', 'refunded', 'partially_refunded'].includes(status)) events.push({ title: 'Payment received', desc: `${amount} ${currency} confirmed by ${route}`, time: at(4), tone: 'success' });
    if (status === 'failed') events.push({ title: 'Payment failed', desc: `${route} reported FAILED`, time: at(6), tone: 'danger' });
    if (status === 'rejected') events.push({ title: 'Payment rejected', desc: `${route} refused the payment`, time: at(3), tone: 'danger' });
    if (status === 'error') events.push({ title: 'Payment error', desc: 'The provider sent an answer we could not act on. It needs a person: ask support.', time: at(7), tone: 'danger' });
    if (status === 'cancelled') events.push({ title: 'Payment cancelled', desc: o.related.CANCEL ? 'Cancelled by partner (POST /payments/{requestId}/cancel)' : `Cancelled at ${route}`, time: at(9), tone: '' });
    if (status === 'pending') events.push({ title: 'Waiting for customer', desc: o.next === 'REDIRECT' ? 'Not finished on the payment page yet. It stays pending until the provider reports an outcome.' : `Waiting for USDT on ${CHAINS[chain]}. An abandoned payment stays pending until you cancel it.`, time: at(2), tone: 'warning' });
    const p = {
      id, ref, gatewayKey: o.gatewayKey, route, status, amount, currency, chain, forwarding: 'PROVIDER', checkoutReturnUrl: null,
      created, completedAt: done ? at(done) : null, fee,
      net: status === 'paid' ? (Number(amount) - Number(fee)).toFixed(2) : '0.00',
      method: o.method,
      offering: o.offering,
      related: o.related,
      customer: `${NAMES[index % NAMES.length]}@example.com`,
      providerRef: `${route.slice(0, 2).toUpperCase()}-${hex(10).toUpperCase()}`,
      events,
    };
    p.next = nextFor(o, p);
    // Delivery status of the payment.status_updated webhook: PENDING (still retrying), DELIVERED or DEAD_LETTER.
    const delivery = index % 7 === 3 ? 'pending' : index % 11 === 5 ? 'dead_letter' : 'delivered';
    p.webhooks = status === 'pending' ? [] : [{ event: 'payment.status_updated', status: delivery, code: delivery === 'delivered' ? 200 : 503, time: at(done + 1) }];
    return p;
  }

  const rows = fixed.map(build);
  const keys = ['crossmint', 'crossmint', 'fp_link', 'fp_card', 'fp_direct', 'sunpay', 'rail'];
  const statuses = ['paid', 'paid', 'paid', 'paid', 'failed', 'pending', 'cancelled', 'paid', 'refunded', 'partially_refunded', 'rejected', 'paid'];
  let time = new Date('2026-11-25T08:00:00Z').getTime();
  for (let i = 0; i < 52; i += 1) {
    time -= (40 + rand() * 600) * 60000;
    const status = pick(statuses);
    // Only a product with related.REFUND can be refunded (here SunPay's card checkout).
    const key = status === 'refunded' || status === 'partially_refunded' ? 'sunpay' : pick(keys);
    const o = OFFERINGS[key];
    const amount = (Math.max(o.min || 0, 5) + rand() * 120).toFixed(2);
    rows.push(build([`req_${hex(10)}`, `ORD-${10480 - i}`, key, status, amount, pick(o.currencies), new Date(time).toISOString()], i + fixed.length));
  }

  window.Portal.data = Object.assign(window.Portal.data || {}, {
    payments: rows,
    gatewayLabels: GATEWAYS,
    methodLabels: METHODS,
    chainLabels: CHAINS,
  });
})();
