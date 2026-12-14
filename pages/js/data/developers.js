/*
 * Sample data for the Developers section: API keys, webhook endpoints, webhook deliveries,
 * API request logs and platform events. Deterministic so every reviewer sees the same data.
 * Replace with GET /dashboard/api-keys, GET /dashboard/webhook-endpoints and GET /dashboard/webhooks.
 * The request log and the event list have no backend yet (proposal, docs/API.md §15.2).
 * No secret is part of this data: API key secrets and webhook signing secrets are answered once,
 * on create or rotate, and never again.
 */
(function () {
  'use strict';

  const NOW = Date.UTC(2026, 10, 27, 12);
  const ago = (mins) => new Date(NOW - mins * 60000).toISOString();

  function seeded(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; }
  const rand = seeded(9157);
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const hex = (n) => Array.from({ length: n }, () => Math.floor(rand() * 16).toString(16)).join('');

  /* Offerings a key can be restricted to (PROVIDER.PRODUCT.VARIANT.ACTION) ------------------ */
  const offerings = [
    'CROSSMINT.PAYMENT_API.START_PAYMENT.PAYIN',
    'CROSSMINT.PAYMENT_API.START_PAYMENT.REFUND',
    'CROSSMINT.PAYMENT_API.START_PAYMENT.QUERY',
    'CROSSMINT.ONRAMP.EXTERNAL_WALLET.PAYIN',
    'CROSSMINT.ONRAMP.EXTERNAL_WALLET.QUERY',
    'FORUMPAY.PAYMENT_API.START_PAYMENT.PAYIN',
    'FORUMPAY.PAYMENT_API.START_PAYMENT.CANCEL',
    'FORUMPAY.PAYMENT_API.WITHDRAWAL.PAYOUT',
    'BLOCKCHAIN_RAIL.PAYMENT_API.TRANSFER.PAYIN',
    'BLOCKCHAIN_RAIL.PAYMENT_API.TRANSFER.QUERY',
  ];

  /* API keys ----------------------------------------------------------------------------
     Real fields: keyId (pk_<12 hex>), label (optional, max 100), status, scopes (PAYMENTS, CARDS, REFUNDS,
     WIDGET; lower-case here), allowedOfferings (null = unlimited; [] here), lastUsedAt, createdAt.
     env (Test/Live) and ips (IP allowlist) are design proposals the backend does not have yet. */
  const apiKeys = [
    { id: 'pk_live_8c21d0b94f2a', label: 'Production checkout', env: 'live', scopes: ['payments'], offerings: [], ips: ['34.120.18.0/24'], created: '2026-06-02T09:14:00Z', lastUsed: ago(2), status: 'active' },
    { id: 'pk_live_3c51b2c4ba78', label: 'Card program backend', env: 'live', scopes: ['payments', 'cards'], offerings: [], ips: [], created: '2026-08-19T13:40:00Z', lastUsed: ago(14), status: 'active' },
    { id: 'pk_live_b180d98bee5b', label: 'integrated-widget-partner-example', env: 'live', scopes: ['payments', 'widget'], offerings: ['BLOCKCHAIN_RAIL', 'CROSSMINT.ONRAMP.EXTERNAL_WALLET.PAYIN', 'CROSSMINT.ONRAMP.EXTERNAL_WALLET.QUERY', 'FORUMPAY.PAYMENT_API.START_PAYMENT.PAYIN'], ips: [], created: '2026-09-03T08:02:00Z', lastUsed: ago(95), status: 'active' },
    { id: 'pk_live_44ba2a1efa11', label: 'Refunds worker', env: 'live', scopes: ['refunds'], offerings: [], ips: ['52.14.201.7'], created: '2026-07-11T16:25:00Z', lastUsed: ago(60 * 21), status: 'active' },
    { id: 'pk_live_d5e07a3c9b16', label: '', env: 'live', scopes: ['widget'], offerings: [], ips: [], created: '2026-10-30T12:20:00Z', lastUsed: null, status: 'active' },
    { id: 'pk_live_9eabd3b4b082', label: 'Cloudflare worker', env: 'live', scopes: ['payments'], offerings: ['FORUMPAY.PAYMENT_API.WITHDRAWAL.PAYOUT'], ips: [], created: '2026-04-28T10:10:00Z', lastUsed: ago(60 * 24 * 38), status: 'revoked' },
    { id: 'pk_test_51f0c7e2d913', label: 'Local development', env: 'test', scopes: ['payments', 'cards'], offerings: [], ips: [], created: '2026-11-02T11:30:00Z', lastUsed: ago(40), status: 'active' },
    { id: 'pk_test_a7d93e0c6b44', label: 'CI integration tests', env: 'test', scopes: ['payments', 'cards', 'refunds'], offerings: [], ips: ['35.231.0.0/16'], created: '2026-10-15T07:45:00Z', lastUsed: ago(60 * 5), status: 'active' },
    { id: 'pk_test_0b6e2f9a1c57', label: 'Staging', env: 'test', scopes: ['payments'], offerings: ['CROSSMINT.PAYMENT_API.START_PAYMENT.PAYIN', 'CROSSMINT.PAYMENT_API.START_PAYMENT.QUERY'], ips: [], created: '2026-09-21T14:05:00Z', lastUsed: ago(60 * 24 * 3), status: 'active' },
  ];
  /** What a key is called on screen: its label, or its key ID when it has none. */
  const keyName = (k) => k.label || k.id;

  /* Webhook endpoints and deliveries --------------------------------------------------- */
  /* The 12 event types of GET /dashboard/webhook-event-types, grouped by the text before the FIRST dot.
     Subscriptions may also use "*" (everything, including types added later) or "<group>.*"
     ("card.*" is every card event; it does not include card_order.*). */
  const WEBHOOK_EVENTS = {
    payment: { area: 'payments', types: ['payment.status_updated'] },
    refund: { area: 'payments', types: ['refund.status_updated'] },
    partner_balance: { area: 'payments', types: ['partner_balance.entry_recorded'] },
    widget_session: { area: 'payments', types: ['widget_session.status_updated'] },
    onramp_session: { area: 'payments', types: ['onramp_session.status_updated'] },
    cardholder: { area: 'cards', types: ['cardholder.status_updated'] },
    card: { area: 'cards', types: ['card.status_updated', 'card.activated', 'card.otp_code'], sensitive: ['card.otp_code'] },
    card_transaction: { area: 'cards', types: ['card_transaction.updated'] },
    card_order: { area: 'cards', types: ['card_order.status_updated'] },
    card_deposit: { area: 'cards', types: ['card_deposit.status_updated'] },
  };
  const ALL_TYPES = Object.values(WEBHOOK_EVENTS).flatMap((g) => g.types);
  const groupOf = (type) => type.slice(0, type.indexOf('.'));
  /** Concrete event types a subscription list covers ("*" and "<group>.*" expand). */
  function expandEvents(list) {
    if (list.includes('*')) return [...ALL_TYPES];
    return ALL_TYPES.filter((t) => list.includes(t) || list.includes(`${groupOf(t)}.*`));
  }
  /** Failed deliveries are retried 1, 5, 30 and 120 minutes after the previous attempt: 5 attempts, then DEAD_LETTER. */
  const RETRY_MINUTES = [1, 5, 30, 120];
  const MAX_ATTEMPTS = RETRY_MINUTES.length + 1;
  /** When a PENDING delivery is next tried, from its createdAt and attemptCount (failed attempts so far). */
  function nextAttemptAt(d) {
    if (d.status !== 'PENDING') return null;
    const mins = RETRY_MINUTES.slice(0, Math.max(d.attemptCount, 0)).reduce((a, b) => a + b, 0);
    return new Date(new Date(d.createdAt).getTime() + mins * 60000).toISOString();
  }
  const uuid = () => `${hex(8)}-${hex(4)}-4${hex(3)}-8${hex(3)}-${hex(12)}`;
  // Payment IDs that exist in data/payments.js, so links to transactions.html?payment= resolve.
  const PAYMENT_IDS = ['req_8f3a91c2e7', 'req_77b0d415aa', 'req_c19e2f0b63', 'req_5d4410ee09', 'req_2ab9c3d871', 'req_e04b7a19c5', 'req_91fd02c6b8'];

  /** Flat webhook body: eventType first, the object's fields, occurredAt. No envelope; the dedupe ID is the X-Webhook-Id header. */
  function eventPayload(eventType, objectId, created) {
    const at = (mins) => new Date(new Date(created).getTime() + mins * 60000).toISOString();
    const fields = {
      'payment.status_updated': { paymentPublicId: objectId, gatewayKey: 'FORUMPAY', status: 'PAID', referenceNumber: 'ORD-10412', amount: '25.00', currency: 'USD' },
      'refund.status_updated': { refundPublicId: objectId, paymentPublicId: 'req_e04b7a19c5', status: 'SUCCEEDED', amount: '32.75', currency: 'USD' },
      'cardholder.status_updated': { cardholderPublicId: objectId, providerKey: 'INTERLACE', status: 'APPROVED' },
      'card.status_updated': { cardPublicId: objectId, status: 'ON_HOLD' },
      'card.activated': { cardPublicId: objectId, status: 'ACTIVE' },
      'card.otp_code': { cardPublicId: objectId, cardholderPublicId: '7d0e2c4a-1b9f-4c3e-8a5d-2f6b1e9c0a47', code: '••••••', issuedAt: created, expiresAt: at(7) },
      'card_transaction.updated': { transactionPublicId: objectId, cardPublicId: '3f9a2c14-8e07-4b56-9d31-c05a7e2f4816', status: 'SETTLED', amount: '18.40', currency: 'USD', merchant: 'Careem' },
      'card_order.status_updated': { orderPublicId: objectId, requestId: 'card-order-1', type: 'ISSUANCE', status: 'PAID', fulfilment: 'SPENT', cardholderPublicId: '7d0e2c4a-1b9f-4c3e-8a5d-2f6b1e9c0a47', network: 'BSC', amount: '131.716146', currency: 'USDT' },
      'card_deposit.status_updated': { cardPublicId: '3f9a2c14-8e07-4b56-9d31-c05a7e2f4816', depositPublicId: objectId, requestId: 'b2c5e0d1-6a4f-4e7b-9c3d-8f1a2b3c4d5e:1', status: 'SETTLED', amount: '100.00', currency: 'USDT', creditedAmount: '98.50', reason: null },
      'partner_balance.entry_recorded': { entryPublicId: objectId, type: 'PREFUNDING_PAYMENT', direction: 'CREDIT', amount: '2000', balanceAfter: '11000', network: 'TRON', currency: 'USDT', orderPublicId: null },
      'widget_session.status_updated': { sessionPublicId: objectId, reference: 'invoice-1001', status: 'PAID', amount: '25.00', currency: 'USD' },
      'onramp_session.status_updated': { sessionPublicId: objectId, reference: 'smoke-ext-1796811978', status: 'PAID', amount: '10.00', currency: 'USD' },
    }[eventType];
    return { eventType, ...fields, occurredAt: created };
  }

  /**
   * One delivery, with the fields of GET /dashboard/webhooks: publicId, endpointPublicId, eventType,
   * status (PENDING | DELIVERED | DEAD_LETTER), attemptCount (failed attempts; 0 = delivered on the first try),
   * lastResponseStatus, lastError, deliveredAt, createdAt. eventId, objectId, payload and durationMs are
   * prototype-only (proposal: delivery detail with body and timing).
   */
  function buildDelivery(endpoint, index, { failing, disabled }) {
    const types = endpoint ? expandEvents(endpoint.enabledEvents) : ['payment.status_updated'];
    const eventType = types[index % types.length];
    const objectId = eventType.startsWith('payment.') ? pick(PAYMENT_IDS) : uuid();
    let mins = 8 + index * (37 + Math.floor(rand() * 40));
    const roll = rand();
    let status = 'DELIVERED';
    if (failing && index < 4) status = index === 0 ? 'PENDING' : 'DEAD_LETTER';
    else if (roll < 0.06) status = 'DEAD_LETTER';
    else if (roll < 0.1) status = 'PENDING';
    if (disabled && status === 'PENDING') status = 'DEAD_LETTER'; // disabling dead-letters what was still pending
    const attemptCount = status === 'DELIVERED' ? (rand() < 0.15 ? 1 : 0) : status === 'DEAD_LETTER' ? MAX_ATTEMPTS : 2 + Math.floor(rand() * 2);
    if (status === 'PENDING') mins = RETRY_MINUTES.slice(0, attemptCount).reduce((a, b) => a + b, 0) - 1; // next try still ahead
    const code = status === 'DELIVERED' ? 200 : pick([404, 500, 502, 503, null]);
    const createdAt = ago(mins);
    return {
      publicId: uuid(),
      endpointPublicId: endpoint ? endpoint.publicId : null,
      eventType,
      status,
      attemptCount,
      lastResponseStatus: code,
      lastError: status === 'DELIVERED' ? null : code ? `HTTP ${code}` : 'Timed out',
      deliveredAt: status === 'DELIVERED' ? new Date(new Date(createdAt).getTime() + (attemptCount ? 60000 : 400)).toISOString() : null,
      createdAt,
      eventId: `evt_${hex(12)}`,
      objectId,
      durationMs: status === 'DELIVERED' ? 80 + Math.floor(rand() * 260) : 10000,
      payload: eventPayload(eventType, objectId, createdAt),
    };
  }

  /* Endpoints: the fields of GET /dashboard/webhook-endpoints. The signing secret is never part of this
     data: the API answers it once, on create and on rotate. */
  const endpointSeeds = [
    { url: 'https://api.theorangecard.com/webhooks/portal', description: 'Production order service', enabledEvents: ['partner_balance.entry_recorded', 'payment.status_updated', 'refund.status_updated'], status: 'ENABLED', createdAt: '2026-05-14T10:00:00Z' },
    { url: 'https://cards.theorangecard.com/hooks/issuing', description: 'Card program lifecycle', enabledEvents: ['card.*', 'card_order.status_updated', 'cardholder.status_updated'], status: 'ENABLED', createdAt: '2026-08-20T09:30:00Z', failing: true },
    { url: 'https://api-test.theorangecard.com/wbhk-processor', description: 'Migrated from the single partner webhook', enabledEvents: ['*'], status: 'ENABLED', createdAt: '2026-11-02T08:00:00Z' },
    { url: 'https://widget.theorangecard.com/hooks/upstream', description: null, enabledEvents: ['payment.status_updated', 'refund.status_updated'], status: 'DISABLED', createdAt: '2026-09-04T15:12:00Z' },
  ];

  const webhookDeliveries = [];
  const webhookEndpoints = endpointSeeds.map(({ failing, ...seed }, i) => {
    const endpoint = { publicId: uuid(), ...seed, updatedAt: seed.createdAt };
    const disabled = seed.status === 'DISABLED';
    const count = disabled ? 6 : 16 - i * 2;
    const list = Array.from({ length: count }, (_, n) => buildDelivery(endpoint, n, { failing, disabled }));
    if (disabled) list.forEach((d) => { d.createdAt = new Date(new Date(d.createdAt).getTime() - 3 * 86400000).toISOString(); if (d.deliveredAt) d.deliveredAt = new Date(new Date(d.deliveredAt).getTime() - 3 * 86400000).toISOString(); });
    webhookDeliveries.push(...list);
    return endpoint;
  });
  // Deliveries from before the per-endpoint migration carry no endpointPublicId (shown as "Legacy").
  Array.from({ length: 3 }, (_, n) => {
    const d = buildDelivery(null, n, {});
    d.createdAt = ago(60 * 24 * (10 + n));
    d.deliveredAt = d.status === 'DELIVERED' ? d.createdAt : null;
    d.payload.occurredAt = d.createdAt;
    return d;
  }).forEach((d) => webhookDeliveries.push(d));

  /* Events (proposal: the backend has no event list) ------------------------------------- */
  const events = [];
  webhookDeliveries.forEach((d) => {
    let event = events.find((e) => e.id === d.eventId);
    if (!event) {
      event = { id: d.eventId, type: d.eventType, objectId: d.objectId, created: d.createdAt, payload: d.payload, delivered: 0, total: 0 };
      events.push(event);
    }
    event.total += 1;
    if (d.status === 'DELIVERED') event.delivered += 1;
  });
  events.sort((a, b) => b.created.localeCompare(a.created));

  /* API request log ----------------------------------------------------------------------- */
  const ROUTES = [
    { method: 'POST', path: () => '/payments', ok: 201, errors: [400, 422, 409], body: () => ({ offeringId: 'CROSSMINT.PAYMENT_API.START_PAYMENT.PAYIN', requestId: pick(PAYMENT_IDS), referenceId: `ORD-${10400 + Math.floor(rand() * 99)}`, amount: '25.00', currency: 'USD' }) },
    { method: 'GET', path: () => `/payments/${pick(PAYMENT_IDS)}`, ok: 200, errors: [404] },
    { method: 'GET', path: () => '/offerings', ok: 200, errors: [401] },
    { method: 'POST', path: () => '/payments/cancel', ok: 200, errors: [409], body: () => ({ requestId: pick(PAYMENT_IDS) }) },
    { method: 'POST', path: () => '/refunds', ok: 201, errors: [422], body: () => ({ requestId: pick(PAYMENT_IDS), amount: '10.00' }) },
    { method: 'POST', path: () => '/payouts', ok: 201, errors: [400, 422], body: () => ({ offeringId: 'FORUMPAY.PAYMENT_API.WITHDRAWAL.PAYOUT', amount: '150.00', currency: 'USDT' }) },
    { method: 'GET', path: () => '/cards/cardholders', ok: 200, errors: [403] },
    { method: 'POST', path: () => '/cards/orders', ok: 201, errors: [403, 422], body: () => ({ cardholderId: `ch_${hex(10)}`, issuer: 'Axys' }) },
    { method: 'POST', path: () => '/widget/sessions', ok: 201, errors: [403, 422], body: () => ({ reference: `invoice-${1000 + Math.floor(rand() * 99)}`, amount: '25.00', currency: 'USD' }) },
  ];
  const ERROR_TEXT = { 400: 'Bad request', 401: 'Invalid API key', 403: 'API key is missing the scope this route needs', 404: 'Not found', 409: 'Payment is no longer pending', 422: 'Amount is below the offering minimum', 429: 'Rate limit exceeded', 500: 'Internal error', 502: 'Provider unavailable', 503: 'Service unavailable' };
  const liveKeys = apiKeys.filter((k) => k.env === 'live' && k.status === 'active');

  function buildRequest(time) {
    const route = pick(ROUTES);
    const roll = rand();
    const status = roll < 0.78 ? route.ok : roll < 0.95 ? pick(route.errors) : pick([429, 500, 502, 503]);
    const path = route.path();
    const key = path.startsWith('/cards') && status !== 403 ? apiKeys[1] : pick(liveKeys);
    const body = route.body ? route.body() : null;
    return {
      id: `rq_${hex(14)}`,
      time,
      method: route.method,
      path,
      status,
      duration: status >= 500 ? 900 + Math.floor(rand() * 2000) : 40 + Math.floor(rand() * 420),
      keyId: key.id,
      keyName: keyName(key),
      ip: pick(['34.120.18.44', '34.120.18.91', '52.14.201.7']),
      requestBody: body,
      responseBody: status >= 400
        ? { error: { code: status, message: ERROR_TEXT[status] } }
        : status === 204 ? null : { ok: true, ...(body?.requestId ? { requestId: body.requestId } : {}), ...(path.startsWith('/payments/req_') ? { requestId: path.split('/')[2], status: 'PAID' } : {}) },
    };
  }

  const apiRequests = [];
  let t = NOW - 45000;
  for (let i = 0; i < 140; i += 1) {
    apiRequests.push(buildRequest(new Date(t).toISOString()));
    t -= (20 + rand() * 600) * 1000;
  }

  window.Portal.data = Object.assign(window.Portal.data || {}, {
    offerings,
    apiKeys,
    webhookEvents: WEBHOOK_EVENTS,
    expandWebhookEvents: expandEvents,
    webhookEndpoints,
    webhookDeliveries,
    webhookRetryMinutes: RETRY_MINUTES,
    nextWebhookAttempt: nextAttemptAt,
    keyName,
    events,
    apiRequests,
    /** Simulates one more request for the Event logs live tail. */
    simulateRequest: (time) => buildRequest(time),
  });
})();
