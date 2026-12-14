/*
 * Hosted checkout design and on-ramp sessions (round 12). Used by Checkout design.
 * Replace with GET / PUT /dashboard/widget/branding (branding, defaults, design, crossmintPageConfigured, logoLimits),
 * GET /dashboard/widget/features and GET /dashboard/widget/onramp-sessions.
 * Enums are the API's upper-case values: theme MIDNIGHT|OCEAN|FOREST|EMBER|GRAPHITE, corners ROUNDED|SOFT|SHARP,
 * logoKind DATA|LINK (+ logoValue), crossmintPage OURS|PROVIDER|null (null = leave it to the platform).
 */
(function () {
  'use strict';

  /* Theme backgrounds are the buyer checkout's own palette (not Portal tokens):
     each is a two-stop gradient the preview paints with, and the accent mixes into it. */
  const THEMES = [
    { id: 'MIDNIGHT', label: 'Midnight', from: '#0b1030', to: '#2a1f55' },
    { id: 'OCEAN', label: 'Ocean', from: '#06262e', to: '#0c4a52' },
    { id: 'FOREST', label: 'Forest', from: '#0a1f12', to: '#16452a' },
    { id: 'EMBER', label: 'Ember', from: '#2a0f08', to: '#6a2a12' },
    { id: 'GRAPHITE', label: 'Graphite', from: '#141414', to: '#2e2e2e' },
  ];
  const CORNERS = [
    { id: 'ROUNDED', label: 'Rounded', desc: 'Soft, friendly', radius: 16 },
    { id: 'SOFT', label: 'Soft', desc: 'Slightly rounded', radius: 8 },
    { id: 'SHARP', label: 'Sharp', desc: 'Square, precise', radius: 0 },
  ];
  const ACCENTS = ['#2f6bff', '#7c5cff', '#14b8b8', '#22c55e', '#f97316', '#ec4899', '#eab308'];
  const CARD_PAGES = [
    { id: '', label: 'Platform default', desc: 'Our page where one is set up, otherwise Crossmint\'s (crossmintPage null)' },
    { id: 'OURS', label: 'Our branded page', desc: 'Your logo (or name), colours and corners around Crossmint\'s card form' },
    { id: 'PROVIDER', label: 'Crossmint\'s page', desc: 'Crossmint\'s own hosted checkout, with Crossmint\'s look' },
  ];
  const DEFAULT_ACCENT = '#2f6bff';

  /* Saved design (what new checkouts use). */
  const design = {
    theme: 'MIDNIGHT', corners: 'ROUNDED', displayName: '', accent: '',
    logoKind: null, logoValue: '', crossmintPage: null, supportUrl: '', termsUrl: '',
  };
  /* False where our own card page is not set up in this environment: card payments then always open on Crossmint's page. */
  const crossmintPageConfigured = true;

  /* GET /dashboard/widget/features: what the platform team has switched on for this partner. */
  const features = {
    checkout: true, onramp: true, buyThenPay: true, skipQuestion: true, payByCard: false,
    limits: { min: null, max: null }, orderWindowHours: 72, purchaseWaitHours: 48,
  };

  const sessions = [
    ['2026-11-26T16:11:17Z', 'demo-1796820077268-b11596b80f03', null, null, 'expired'],
    ['2026-11-26T16:11:03Z', 'demo-1796820063646-e714ee48ccbb', null, null, 'expired'],
    ['2026-11-26T16:10:55Z', 'demo-1796820055129-050a9293f047', null, null, 'expired'],
    ['2026-11-26T16:07:03Z', 'demo-1796819823155-867591bc0f65', '25.00', '0xb77e…e6fe', 'cancelled'],
    ['2026-11-26T16:03:39Z', 'demo-1796819619445-8ed14c7cc027', null, null, 'expired'],
    ['2026-11-26T15:27:02Z', 'ui-smoke-1796817421', '10.00', '0xf280…f76f', 'cancelled'],
    ['2026-11-26T14:11:37Z', 'smoke3-PROVIDER-1796812896', '10.00', '0x1d16…5bCe', 'cancelled'],
    ['2026-11-26T14:11:34Z', 'smoke3-OURS-1796812894', '10.00', '0x1d16…5bCe', 'cancelled'],
    ['2026-11-26T14:11:31Z', 'smoke3-DEFAULT-1796812891', '10.00', '0x1d16…5bCe', 'cancelled'],
    ['2026-11-26T13:59:55Z', 'smoke2-OURS-1796812195', '10.00', '0x1d16…5bCe', 'cancelled'],
    ['2026-11-26T13:59:38Z', 'smoke-OURS-1796812178', null, null, 'expired'],
    ['2026-11-26T13:56:18Z', 'smoke-ext-1796811978', '10.00', '0x1d16…5bCe', 'paid'],
    ['2026-11-25T18:22:40Z', 'order-55120', '75.00', '0x9a0c…21d4', 'paid'],
    ['2026-11-25T11:05:12Z', 'order-55102', '40.00', '0x44be…0a7f', 'paid'],
    ['2026-11-25T10:40:00Z', 'order-55098', '60.00', '0x7c21…9e03', 'pending'],
    ['2026-11-25T09:12:31Z', 'order-55090', null, null, 'created'],
    ['2026-11-24T17:44:09Z', 'order-55071', '30.00', '0x5d0e…b1a2', 'failed'],
    ['2026-11-24T15:02:47Z', 'order-55066', '45.00', '0x2f9a…41cc', 'rejected'],
    ['2026-11-24T12:30:18Z', 'order-55058', '25.00', '0x0b3d…e7f0', 'error'],
    ['2026-11-23T19:21:55Z', 'order-55031', '80.00', '0x93ae…5d16', 'refunded'],
    ['2026-11-23T14:08:02Z', 'order-55024', '100.00', '0x61c4…0a9b', 'partially_refunded'],
  ].map(([created, reference, amount, wallet, status], i) => ({
    id: `ors_${(0x5a1f00 + i * 7919).toString(16)}`, created, reference, amount, currency: amount ? 'USD' : null, wallet, status,
  }));

  window.Portal.data = Object.assign(window.Portal.data || {}, {
    checkout: Object.freeze({ THEMES, CORNERS, ACCENTS, CARD_PAGES, DEFAULT_ACCENT, design, features, crossmintPageConfigured, onrampSessions: sessions }),
  });
})();
