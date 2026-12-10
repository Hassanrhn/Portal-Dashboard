/*
 * Hosted checkout design and on-ramp sessions (round 12). Used by Checkout design.
 * Replace with GET /checkout/design and GET /widget/onramp-sessions.
 */
(function () {
  'use strict';

  /* Theme backgrounds are the buyer checkout's own palette (not Portal tokens):
     each is a two-stop gradient the preview paints with, and the accent mixes into it. */
  const THEMES = [
    { id: 'midnight', label: 'Midnight', from: '#0b1030', to: '#2a1f55' },
    { id: 'ocean', label: 'Ocean', from: '#06262e', to: '#0c4a52' },
    { id: 'forest', label: 'Forest', from: '#0a1f12', to: '#16452a' },
    { id: 'ember', label: 'Ember', from: '#2a0f08', to: '#6a2a12' },
    { id: 'graphite', label: 'Graphite', from: '#141414', to: '#2e2e2e' },
  ];
  const CORNERS = [
    { id: 'rounded', label: 'Rounded', desc: 'Soft, friendly', radius: 16 },
    { id: 'soft', label: 'Soft', desc: 'Slightly rounded', radius: 8 },
    { id: 'sharp', label: 'Sharp', desc: 'Square, precise', radius: 0 },
  ];
  const ACCENTS = ['#2f6bff', '#7c5cff', '#14b8b8', '#22c55e', '#f97316', '#ec4899', '#eab308'];
  const CARD_PAGES = [
    { id: 'default', label: 'Platform default', desc: 'Our page where one is set up, otherwise Crossmint\'s' },
    { id: 'ours', label: 'Our branded page', desc: 'Your logo (or name), colours and corners around Crossmint\'s card form' },
    { id: 'provider', label: 'Crossmint\'s page', desc: 'Crossmint\'s own hosted checkout, with Crossmint\'s look' },
  ];
  const DEFAULT_ACCENT = '#2f6bff';

  /* Saved design (what new checkouts use). */
  const design = {
    theme: 'midnight', corners: 'rounded', displayName: '', accent: '',
    logoMode: 'none', logoUrl: '', cardPage: 'default', supportUrl: '', termsUrl: '',
  };

  /* Feature flags the platform team switches on per partner. */
  const features = { onrampByCard: true, buyFirstThenPay: false };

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
  ].map(([created, reference, amount, wallet, status], i) => ({
    id: `ors_${(0x5a1f00 + i * 7919).toString(16)}`, created, reference, amount, currency: amount ? 'USD' : null, wallet, status,
  }));

  window.Portal.data = Object.assign(window.Portal.data || {}, {
    checkout: Object.freeze({ THEMES, CORNERS, ACCENTS, CARD_PAGES, DEFAULT_ACCENT, design, features, onrampSessions: sessions }),
  });
})();
