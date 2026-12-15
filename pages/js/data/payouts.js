/*
 * Sample payouts: USDT withdrawals from the partner's deposits to a crypto address through ForumPay
 * (offering FORUMPAY.WALLET_API.START_PAYOUT.PAYOUT, POST /payments/payouts).
 * Deterministic so every reviewer sees the same data. Replace with the payouts list and GET /payments/{requestId}.
 * Status (PayoutStatus, lower case): pending_approval → approved → sent → paid, or failed / rejected.
 * The approval step is Portal's own; the API call is made once a payout is approved. Withdrawals cannot be
 * cancelled once sent. The network fee comes out of the amount: `fee` is what the network took, known only
 * once the payout is sent (no fixed fee is published).
 */
(function () {
  'use strict';

  const OFFERING = 'FORUMPAY.WALLET_API.START_PAYOUT.PAYOUT';
  /* Chain names as the payout call takes them (not the USDT_… names a deposit uses). */
  const NETWORKS = {
    TRON: { chain: 'Tron', sampleFee: 1 },
    ETHEREUM: { chain: 'Ethereum', sampleFee: 2.4 },
    POLYGON: { chain: 'Polygon', sampleFee: 0.02 },
  };
  const REQUESTERS = ['pocket@pocket.com', 'finance@theorangecard.com', 'ops@theorangecard.com'];
  const APPROVERS = ['pocket@pocket.com', 'finance@theorangecard.com'];
  const BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  const MIN = 60000;

  function seeded(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; }
  const rand = seeded(7319);
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const hex = (n) => Array.from({ length: n }, () => Math.floor(rand() * 16).toString(16)).join('');
  const address = (network) => (network === 'TRON' ? `T${Array.from({ length: 33 }, () => pick(BASE58)).join('')}` : `0x${hex(40)}`);
  const txHash = (network) => (network === 'TRON' ? hex(64) : `0x${hex(64)}`);
  const iso = (ms) => new Date(ms).toISOString();

  /** Builds one payout with the timestamps its status implies. */
  function build({ status, network, amount, created, requestedBy }, index) {
    const t = new Date(created).getTime();
    const approved = !['pending_approval', 'rejected'].includes(status);
    const sent = ['sent', 'paid'].includes(status);
    const p = {
      id: `po_${hex(10)}`,
      ref: `WD-${2060 - index}`,
      status,
      currency: 'USDT',
      network,
      address: address(network),
      amount,
      fee: null,
      created,
      requestedBy,
      approvedBy: approved ? APPROVERS.find((a) => a !== requestedBy) : null,
      approvedAt: approved ? iso(t + (14 + index * 3) * MIN) : null,
      sentAt: null,
      confirmedAt: null,
      txHash: null,
      failedAt: null,
      rejectedBy: null,
      rejectedAt: null,
    };
    if (sent) {
      p.sentAt = iso(new Date(p.approvedAt).getTime() + 3 * MIN);
      p.txHash = txHash(network);
      p.fee = NETWORKS[network].sampleFee.toFixed(6);
    }
    if (status === 'paid') p.confirmedAt = iso(new Date(p.sentAt).getTime() + (network === 'ETHEREUM' ? 6 : 2) * MIN);
    if (status === 'failed') p.failedAt = iso(new Date(p.approvedAt).getTime() + 4 * MIN);
    if (status === 'rejected') {
      p.rejectedBy = APPROVERS.find((a) => a !== requestedBy);
      p.rejectedAt = iso(t + 40 * MIN);
    }
    return p;
  }

  // The newest rows are fixed so the queue always shows each state.
  const fixed = [
    { status: 'pending_approval', network: 'TRON', amount: '2400.000000', created: '2026-11-27T09:12:00Z', requestedBy: 'finance@theorangecard.com' },
    { status: 'pending_approval', network: 'POLYGON', amount: '1850.750000', created: '2026-11-27T08:03:00Z', requestedBy: 'ops@theorangecard.com' },
    { status: 'approved', network: 'ETHEREUM', amount: '640.000000', created: '2026-11-27T07:40:00Z', requestedBy: 'pocket@pocket.com' },
    { status: 'sent', network: 'TRON', amount: '315.200000', created: '2026-11-27T06:58:00Z', requestedBy: 'ops@theorangecard.com' },
    { status: 'pending_approval', network: 'ETHEREUM', amount: '4200.000000', created: '2026-11-26T17:25:00Z', requestedBy: 'pocket@pocket.com' },
    { status: 'paid', network: 'TRON', amount: '980.000000', created: '2026-11-26T14:10:00Z', requestedBy: 'finance@theorangecard.com' },
    { status: 'failed', network: 'POLYGON', amount: '120.000000', created: '2026-11-26T11:47:00Z', requestedBy: 'ops@theorangecard.com' },
  ];

  const rows = fixed.map(build);
  const statuses = ['paid', 'paid', 'paid', 'paid', 'paid', 'failed', 'rejected', 'paid'];
  const networks = Object.keys(NETWORKS);
  let time = new Date('2026-11-26T09:00:00Z').getTime();
  for (let i = 0; i < 29; i += 1) {
    time -= (8 + rand() * 40) * 60 * MIN;
    const status = pick(statuses);
    rows.push(build({
      status,
      network: pick(networks),
      amount: `${(40 + rand() * (status === 'paid' ? 2600 : 900)).toFixed(2)}0000`,
      created: iso(time),
      requestedBy: pick(REQUESTERS),
    }, i + fixed.length));
  }

  /* A withdrawal counts as spent from the moment it is requested; FAILED and REJECTED give the amount back. */
  const SPENT = ['pending_approval', 'approved', 'sent', 'paid'];
  const REFUNDS_USD = 1240.35;
  const AVAILABLE_SAMPLE = 18420.55;
  const spentNow = () => rows.filter((p) => SPENT.includes(p.status)).reduce((s, p) => s + Number(p.amount), 0);
  // PAID USD + USDT deposits (1:1; EUR does not count), set so the sample starts with AVAILABLE_SAMPLE to withdraw.
  const paidDepositsUsd = AVAILABLE_SAMPLE + REFUNDS_USD + spentNow();

  /** available = PAID USD/USDT deposits − refunds − withdrawals (pending ones included). */
  function available() {
    const withdrawals = spentNow();
    return {
      paidDeposits: paidDepositsUsd.toFixed(2),
      refunds: REFUNDS_USD.toFixed(2),
      withdrawals: withdrawals.toFixed(2),
      available: Math.max(0, paidDepositsUsd - REFUNDS_USD - withdrawals).toFixed(2),
    };
  }

  window.Portal.data = Object.assign(window.Portal.data || {}, {
    payouts: rows,
    payoutConfig: {
      OFFERING,
      NETWORKS,
      CURRENCY: 'USDT',
      SPENT,
      APPROVAL_THRESHOLD: '1000.00',
      available,
    },
  });
})();
