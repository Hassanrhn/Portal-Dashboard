/*
 * Sample refunds, derived from the shared payments (load after data/payments.js).
 * Replace with GET /payments/{requestId}/refunds (scope REFUNDS); a portal-wide list is a proposal.
 * RefundStatus: pending, refunded, failed, cancelled, error (lower case). A refunded / partially refunded payment
 * has REFUNDED refunds; a few paid payments carry a pending, failed, cancelled or error one, which leaves the
 * payment itself PAID. `id` is the partner's own refund requestId (idempotency key, unique per payment);
 * `referenceId` is an optional credit note; `reason` is free text (providerParams.refundReason).
 * Deterministic.
 */
(function () {
  'use strict';

  const payments = window.Portal.data.payments;
  const NOW = Date.UTC(2026, 10, 27, 12);
  const MIN = 60000;
  const REASONS = ['Customer returned the item', 'Charged twice by mistake', '', 'Order cancelled before shipping', 'Goodwill credit'];
  const REQUESTERS = ['pocket@pocket.com', 'finance@theorangecard.com', 'ops@theorangecard.com'];

  function seeded(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; }
  const rand = seeded(5150);
  const hex = (n) => Array.from({ length: n }, () => Math.floor(rand() * 16).toString(16)).join('');
  const iso = (ms) => new Date(Math.min(ms, NOW)).toISOString();

  function build(p, { status, amount, delayMins }, index) {
    const created = iso(new Date(p.created).getTime() + delayMins * MIN);
    const settle = new Date(created).getTime() + 95 * MIN;
    return {
      id: `rf-${hex(8)}`,
      paymentId: p.id,
      ref: p.ref,
      referenceId: index % 3 === 0 ? `CN-2026-${String(31 + index).padStart(4, '0')}` : null,
      offeringId: p.related.REFUND,
      route: p.route,
      gatewayKey: p.gatewayKey,
      method: p.method,
      currency: p.currency,
      paidAmount: p.amount,
      fee: p.fee,
      amount,
      reason: REASONS[index % REASONS.length],
      status,
      created,
      requestedBy: REQUESTERS[index % REQUESTERS.length],
      completedAt: status === 'pending' ? null : iso(settle),
    };
  }

  const rows = [];
  let n = 0;
  payments.filter((p) => p.status === 'refunded' || p.status === 'partially_refunded').forEach((p) => {
    const share = p.status === 'refunded' ? 1 : 0.4;
    rows.push(build(p, { status: 'refunded', amount: (Number(p.amount) * share).toFixed(2), delayMins: 1440 }, n));
    n += 1;
  });

  // In-flight and unsuccessful refunds sit on payments that are still PAID (partial amounts are common).
  const refundablePaid = payments.filter((p) => p.status === 'paid' && p.related.REFUND);
  [[0, 'pending', 1], [1, 'pending', 0.5], [2, 'failed', 1], [3, 'cancelled', 0.4], [4, 'error', 1]]
    .filter(([i]) => refundablePaid[i])
    .forEach(([i, status, share], k) => {
      const p = refundablePaid[i];
      rows.push(build(p, { status, amount: (Number(p.amount) * share).toFixed(2), delayMins: 90 + k * 140 }, n));
      n += 1;
    });
  // The partially refunded payment in the fixed set also has a second refund on its way.
  const partial = payments.find((p) => p.id === 'req_b2913fe6a0');
  if (partial) { rows.push(build(partial, { status: 'pending', amount: '30.00', delayMins: 2880 }, n)); n += 1; }

  rows.sort((a, b) => b.created.localeCompare(a.created));

  /**
   * The payment's refund figures, as RefundedPaymentDto returns them:
   * refundedAmount = settled (REFUNDED) refunds; refundPendingAmount = PENDING ones;
   * refundableAmount = what a further refund may claim. ERROR refunds are neither settled nor released,
   * so they still hold their amount.
   */
  function summary(p) {
    const list = rows.filter((r) => r.paymentId === p.id);
    const sum = (status) => list.filter((r) => r.status === status).reduce((s, r) => s + Number(r.amount), 0);
    const refunded = sum('refunded');
    const pending = sum('pending');
    const held = sum('error');
    const canRefund = Boolean(p.related && p.related.REFUND) && (p.status === 'paid' || p.status === 'partially_refunded');
    return {
      refundedAmount: refunded.toFixed(2),
      refundPendingAmount: pending.toFixed(2),
      refundableAmount: canRefund ? Math.max(0, Number(p.amount) - refunded - pending - held).toFixed(2) : '0.00',
    };
  }

  /** Records a new refund: it starts PENDING and does not change the payment's status. */
  function add(p, { requestId, referenceId, amount, reason, requestedBy }) {
    const r = {
      id: requestId, paymentId: p.id, ref: p.ref, referenceId: referenceId || null, offeringId: p.related.REFUND,
      route: p.route, gatewayKey: p.gatewayKey, method: p.method, currency: p.currency, paidAmount: p.amount, fee: p.fee,
      amount, reason: reason || '', status: 'pending', created: new Date(NOW).toISOString(), requestedBy, completedAt: null,
    };
    rows.unshift(r);
    return r;
  }

  const newRequestId = () => `rf-${Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => b.toString(16).padStart(2, '0')).join('')}`;

  window.Portal.data = Object.assign(window.Portal.data || {}, { refunds: rows, refundSummary: summary, addRefund: add, newRefundRequestId: newRequestId });
})();
