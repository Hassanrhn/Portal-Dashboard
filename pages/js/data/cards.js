/*
 * Sample card program data shared by Cardholders, Card orders, Partner Balance, Issuers and the Overview card panel.
 * Deterministic so every reviewer sees the same data. Replace with the /cards endpoints in docs/API.md (8.6 to 8.8).
 * One API key with the CARDS scope reaches every issuer (the scope is all or nothing). The three programs (AXYS,
 * HYPERCARD, INTERLACE) share these pages; Interlace also has a Gateway variant that is not enabled for this partner.
 * Card networks: Axys and Interlace issue Visa, Hypercard issues Mastercard. Each issuer is shown by its own
 * logo (card art in assets/issuers/), never by the network logo.
 */
(function () {
  'use strict';

  const NOW = Date.UTC(2026, 10, 27, 12);
  const DAY = 86400000;
  const MIN = 60000;

  // Card events the platform sends for every issuer.
  const CARD_EVENTS = ['cardholder.status_updated', 'card.status_updated', 'card.activated', 'card_order.status_updated', 'card_deposit.status_updated', 'card_transaction.updated'];

  /*
   * Products are priced in their own currency (USD) and every order is paid in USDT. depositLimits and the
   * service fees mirror GET /cards/products; cardFee is the provider's own issuance fee.
   */
  const ISSUERS = [
    {
      name: 'Axys', providerKey: 'AXYS', network: 'visa', logo: 'assets/issuers/axys.png', status: 'connected', program: 'Orange Visa Debit',
      currencies: ['USD cards', 'Paid in USDT'], networks: ['TRON', 'BSC'], nameOnCard: 'required',
      lastWebhook: '2026-11-27T11:48:00Z', events: CARD_EVENTS,
      products: [
        { id: 'cp_axys_vv_usd', name: 'Visa Virtual USD', type: 'virtual', currency: 'USD', cardFee: '20', serviceIssuanceFee: '6.5', serviceDepositPercent: '2.5',
          depositLimits: { minPerTransaction: '10', maxPerTransaction: '100000', minInitialDeposit: '10', requiresInitialDeposit: true } },
        { id: 'cp_axys_vp_usd', name: 'Visa Physical USD', type: 'physical', currency: 'USD', cardFee: '45', serviceIssuanceFee: '6.5', serviceDepositPercent: '2.5',
          depositLimits: { minPerTransaction: '10', maxPerTransaction: '100000', minInitialDeposit: '25', requiresInitialDeposit: true } },
      ],
    },
    {
      name: 'Hypercard', providerKey: 'HYPERCARD', network: 'mastercard', logo: 'assets/issuers/hypercard.png', status: 'connected', program: 'Orange Mastercard Prepaid',
      currencies: ['USD cards', 'Paid in USDT'], networks: ['TRON', 'BSC'], nameOnCard: 'cardholder',
      lastWebhook: '2026-11-27T10:05:00Z', events: CARD_EVENTS,
      products: [
        { id: 'cp_hyper_mv_usd', name: 'Mastercard Virtual USD', type: 'virtual', currency: 'USD', cardFee: '20', serviceIssuanceFee: '5', serviceDepositPercent: '3',
          depositLimits: { minPerTransaction: '20', maxPerTransaction: '50000', minInitialDeposit: '20', requiresInitialDeposit: true } },
        { id: 'cp_hyper_mp_usd', name: 'Mastercard Physical USD', type: 'physical', currency: 'USD', cardFee: '50', serviceIssuanceFee: '5', serviceDepositPercent: '3',
          depositLimits: { minPerTransaction: '20', maxPerTransaction: '50000', minInitialDeposit: null, requiresInitialDeposit: false } },
      ],
    },
    {
      name: 'Interlace', providerKey: 'INTERLACE', network: 'visa', logo: 'assets/issuers/interlace.png', status: 'connected', program: 'Orange Travel Card',
      currencies: ['USD cards', 'Paid in USDT'], networks: ['TRON', 'BSC'], nameOnCard: 'cardholder', wholeCents: true,
      lastWebhook: '2026-11-27T09:12:00Z', events: CARD_EVENTS,
      // The two Interlace variants. Gateway answers 400 for this partner until we enable it.
      variants: [
        { providerKey: 'INTERLACE', label: 'Merchant of record', enabled: true },
        { providerKey: 'INTERLACE_GATEWAY', label: 'Gateway', enabled: false, error: 'Card provider "INTERLACE_GATEWAY" is not enabled' },
      ],
      products: [
        { id: 'cp_interlace_vv_usd', name: 'Visa Virtual USD', type: 'virtual', currency: 'USD', cardFee: '15', serviceIssuanceFee: '4', serviceDepositPercent: '2',
          depositLimits: { minPerTransaction: '5', maxPerTransaction: '20000', minInitialDeposit: '5', requiresInitialDeposit: true } },
      ],
    },
  ];
  const NETWORK_DECIMALS = { TRON: 6, BSC: 18 };
  const INTERLACE_NETWORK_REFUSAL = 'This card is paid in USDT on the TRON or BNB Smart Chain (BSC) network only.';

  // Countries the sample cardholders live in; name, dial code and flag come from the shared Portal.countries list.
  const ADDRESSES = { AE: ['Dubai', '00000'], GB: ['London', 'EC2A 4NE'], US: ['Austin', '78701'], DE: ['Berlin', '10115'], SG: ['Singapore', '018956'], FR: ['Paris', '75002'] };
  const COUNTRIES = Object.entries(ADDRESSES).map(([code, [city, postal]]) => ({ ...window.Portal.countries.find((c) => c.code === code), city, postal }));

  const PEOPLE = [
    ['Ava', 'Haddad'], ['Noah', 'Fischer'], ['Mia', 'Tanaka'], ['Liam', 'Okafor'], ['Zara', 'Khan'], ['Omar', 'Saleh'],
    ['Lena', 'Weber'], ['Ravi', 'Menon'], ['Sara', 'Lindqvist'], ['Theo', 'Martin'], ['Yuki', 'Sato'], ['Ines', 'Moreau'],
    ['Karim', 'Nasser'], ['Chloe', 'Bennett'], ['Jonas', 'Becker'], ['Priya', 'Shah'], ['Leo', 'Rossi'], ['Hana', 'Kim'],
    ['Adam', 'Novak'], ['Maya', 'Cohen'], ['Ethan', 'Wright'], ['Nora', 'Aziz'], ['Felix', 'Wagner'], ['Lucia', 'Garcia'],
    ['Samir', 'Rahman'], ['Elena', 'Popescu'], ['Daniel', 'Reyes'], ['Aisha', 'Bello'], ['Marco', 'Bianchi'], ['Julia', 'Kowalski'],
  ];
  const STREETS = ['12 Marina Walk', '48 Old Street', '901 Congress Ave', '7 Torstraße', '1 Raffles Place', '22 Rue du Mail'];

  function seeded(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; }
  const rand = seeded(2711);
  const hex = (n) => Array.from({ length: n }, () => Math.floor(rand() * 16).toString(16)).join('');
  const digits = (n) => Array.from({ length: n }, () => Math.floor(rand() * 10)).join('');
  const iso = (t) => new Date(t).toISOString();

  /* Enrolments ------------------------------------------------------------------- */
  // Label, badge key (STATUS_TONE) and what the portal tells the partner, per enrolment status (Part 10 §5).
  const ENROLMENT = {
    DRAFT: { label: 'Draft', tone: 'draft', detail: 'The application was saved but not yet sent to {issuer}.' },
    PENDING: { label: 'Pending', tone: 'pending', detail: 'The application is being passed to {issuer}. This page refreshes by itself.' },
    UNDER_REVIEW: { label: 'Under review', tone: 'under_review', detail: '{issuer} and the issuing bank are checking the person and their documents. Nothing is needed from you — the decision arrives by itself, usually within minutes.' },
    APPROVED: { label: 'Approved', tone: 'approved', detail: '{issuer} has approved this person. You can issue a card.' },
    COMPLIANCE_DECLINE: { label: 'Declined', tone: 'compliance_decline', detail: '{issuer} declined this person. A decision cannot be changed from here, and the profile cannot be edited — contact support if you believe it is wrong.' },
    ADMIN_DECLINE: { label: 'Declined by our team', tone: 'admin_decline', detail: 'Our team declined this person. Contact support.' },
    ERROR: { label: 'Needs another try', tone: 'error', detail: "The application did not reach a decision, for example because the identity check was refused or a document could not be read. Send the documents again to retry — and correct the person's details there if they were the problem. The reason, when {issuer} gave one, is shown with the status." },
    SUSPENDED: { label: 'Suspended', tone: 'suspended', detail: 'This person is suspended. Cards cannot be issued. Contact support.' },
    OFFBOARDED: { label: 'Offboarded', tone: 'offboarded', detail: 'This person has been offboarded.' },
  };
  const NOT_ENROLLED = { label: 'Not enrolled', tone: 'not_enrolled', detail: '' };
  /** { label, tone, detail } for an enrolment status, with the issuer named in the detail. */
  const enrolmentInfo = (status, issuer = 'the issuer') => {
    const info = ENROLMENT[status] || NOT_ENROLLED;
    return { ...info, detail: info.detail.replace(/\{issuer\}/g, issuer) };
  };
  /** The tab an enrolment status belongs to on the Cardholders page. */
  function enrolmentGroup(status) {
    if (status === 'APPROVED') return 'approved';
    if (['DRAFT', 'PENDING', 'UNDER_REVIEW'].includes(status)) return 'review';
    if (['COMPLIANCE_DECLINE', 'ADMIN_DECLINE', 'ERROR'].includes(status)) return 'declined';
    if (['SUSPENDED', 'OFFBOARDED'].includes(status)) return 'suspended';
    return 'none';
  }
  /** The cardholder's enrolment with their own issuer (the one the dashboard shows first). */
  const enrolmentOf = (holder) => holder.enrolments.find((e) => e.issuer === holder.issuer) || null;
  const enrolmentStatus = (holder) => enrolmentOf(holder)?.status || null;

  const ENROL_CYCLE = ['APPROVED', 'APPROVED', 'APPROVED', 'APPROVED', 'UNDER_REVIEW', 'APPROVED', 'COMPLIANCE_DECLINE', 'APPROVED', 'PENDING', 'APPROVED', 'ERROR', 'APPROVED', 'DRAFT', 'APPROVED', 'APPROVED'];
  const ENROL_OVERRIDE = { 17: 'SUSPENDED', 23: 'ADMIN_DECLINE', 26: 'OFFBOARDED' };
  const ERROR_REASON = { reason: 'DOCUMENT_UNREADABLE', message: 'The back of the identity document could not be read.' };

  function enrolmentEvents(status, created) {
    const at = (m) => iso(created + m * MIN);
    const ev = [{ title: 'Cardholder created', desc: status === 'DRAFT' ? 'Saved as a draft. Not yet sent to the issuer.' : 'Application sent to the issuer', time: at(0), tone: '' }];
    const push = (title, s, tone, m, extra = '') => ev.push({ title, desc: `cardholder.status_updated · ${s}${extra}`, time: at(m), tone });
    if (status === 'DRAFT') return ev;
    if (status === 'PENDING') { push('Pending', 'PENDING', 'warning', 1); return ev; }
    push('Under review', 'UNDER_REVIEW', 'warning', 20);
    if (status === 'UNDER_REVIEW') return ev;
    if (status === 'COMPLIANCE_DECLINE') { push('Declined', 'COMPLIANCE_DECLINE', 'danger', 300); return ev; }
    if (status === 'ADMIN_DECLINE') { push('Declined by our team', 'ADMIN_DECLINE', 'danger', 300); return ev; }
    if (status === 'ERROR') { push('Needs another try', 'ERROR', 'danger', 45, ` · ${ERROR_REASON.reason}`); return ev; }
    push('Approved', 'APPROVED', 'success', 180);
    if (status === 'SUSPENDED') push('Suspended', 'SUSPENDED', 'danger', 9 * 24 * 60);
    if (status === 'OFFBOARDED') push('Offboarded', 'OFFBOARDED', '', 9 * 24 * 60);
    return ev;
  }

  /* Cardholders ---------------------------------------------------------------- */
  const GENDER = { 0: 'Male', 1: 'Female', 2: 'Unspecified' };
  const cardholders = PEOPLE.map(([first, last], i) => {
    const country = COUNTRIES[i % COUNTRIES.length];
    const issuer = ['Axys', 'Interlace', 'Hypercard'][i % 3];
    const created = NOW - (2 + i * 2.6 + rand()) * DAY;
    const status = ENROL_OVERRIDE[i] || ENROL_CYCLE[i % ENROL_CYCLE.length];
    return {
      id: `ch_${hex(12)}`, first, last, name: `${first} ${last}`,
      email: `${first}.${last}@example.com`.toLowerCase(),
      phone: `${country.dial} ${digits(3)} ${digits(4)}`,
      country: country.code, issuer,
      dob: `${1970 + ((i * 7) % 30)}-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 27) + 1).padStart(2, '0')}`,
      nationality: country.code, birthCountry: country.code, gender: i % 7 === 4 ? 2 : i % 2,
      address: { line1: STREETS[i % STREETS.length], city: country.city, state: '', postal: country.postal, country: country.code },
      created: iso(created), events: enrolmentEvents(status, created),
      // GET /cards/cardholders/{id} → enrolments: one per card provider the person was sent to.
      enrolments: [
        { issuer, providerKey: ISSUERS.find((x) => x.name === issuer).providerKey, status, ...(status === 'ERROR' ? ERROR_REASON : { reason: null, message: null }), created: iso(created) },
        ...(i % 5 === 1 && issuer !== 'Hypercard' ? [{ issuer: 'Hypercard', providerKey: 'HYPERCARD', status: 'UNDER_REVIEW', reason: null, message: null, created: iso(created + 5000) }] : []),
      ],
    };
  });

  /* Cards and their orders ------------------------------------------------------- */
  // Mirrors GET /cards/orders: type (issuance | deposit), payment status, fulfilment, payment source,
  // network and the amount breakdown. Amounts are strings, like the API.
  const cards = [];
  const orders = [];
  const FX = 0.015032;          // provider's exchange fee on the deposit, as a share of the amount (inside the deposit cost)
  const n8 = (v) => String(Number(Number(v).toFixed(8)));
  /** A figure rounded UP to what the network carries (USDT: 6 places on TRON, 18 on BSC). */
  function roundUp(value, decimals) {
    if (decimals >= 8) return n8(value);
    const f = 10 ** decimals;
    return String(Math.ceil(Number((Number(value) * f).toFixed(4))) / f);
  }

  /**
   * Cost of an order in USDT, split the way GET /cards/products/{id}/funding-quote (new card) and
   * GET /cards/{id}/deposit-quote (top-up) return it, plus the partner's own fee the order adds.
   */
  function quote({ kind, amount, product, ownFee = 0, network = 'TRON' }) {
    const amt = Number(amount);
    const issuance = kind === 'issuance';
    const depositCost = amt * (1 + FX);
    const cardFee = issuance ? Number(product.cardFee) : 0;
    const serviceIssuance = issuance ? Number(product.serviceIssuanceFee) : 0;
    const serviceDeposit = (amt * Number(product.serviceDepositPercent)) / 100;
    const total = depositCost + cardFee + serviceIssuance + serviceDeposit;
    const owed = total + Number(ownFee || 0);
    const decimals = NETWORK_DECIMALS[network] ?? 6;
    return {
      credited: String(amt), depositCost: n8(depositCost), depositFee: n8(amt * FX),
      issuanceFee: issuance && cardFee ? String(cardFee) : null,
      serviceIssuanceFee: issuance ? String(serviceIssuance) : null,
      serviceDepositFee: n8(serviceDeposit), serviceDepositPercent: product.serviceDepositPercent,
      providerShare: n8(depositCost + cardFee), partnerOwnFee: Number(ownFee) ? String(Number(ownFee)) : null,
      total: n8(total), owed: n8(owed), payable: roundUp(owed, decimals), payableDecimals: decimals,
    };
  }

  /* Order states ------------------------------------------------------------------ */
  const FINAL_FULFILMENTS = ['delivered', 'returned'];
  /**
   * Where the order stands for the partner (tabs and KPIs): needs_attention (NEEDS_REVIEW, or PAID and STALLED),
   * awaiting_payment (PENDING, DETECTED, EXPIRED), in_progress (PAID, fulfilment not final), completed
   * (DELIVERED or RETURNED) or cancelled (CANCELLED, CLOSED).
   */
  function stateOf(o) {
    if (o.status === 'cancelled' || o.status === 'closed') return 'cancelled';
    if (o.status === 'needs_review' || (o.status === 'paid' && o.fulfilment === 'stalled')) return 'needs_attention';
    if (['pending', 'detected', 'expired'].includes(o.status)) return 'awaiting_payment';
    return FINAL_FULFILMENTS.includes(o.fulfilment) ? 'completed' : 'in_progress';
  }
  /** Whether the payment panel keeps re-reading the order (every 15 s). STALLED counts as moving. */
  const isMoving = (o) => ['pending', 'detected', 'expired', 'needs_review'].includes(o.status) || (o.status === 'paid' && !FINAL_FULFILMENTS.includes(o.fulfilment));
  /** Short list chip [badge key, label], as the order list words it. */
  function chipOf(o) {
    if (o.status === 'pending') return ['awaiting_payment', 'Unpaid'];
    if (o.status === 'detected') return ['detected', 'Confirming'];
    if (o.status === 'expired') return ['window_closed', 'Window closed'];
    if (o.status === 'needs_review') return ['in_review', 'In review'];
    if (o.status === 'cancelled') return ['cancelled', 'Cancelled'];
    if (o.status === 'closed') return ['closed', 'Closed'];
    if (o.fulfilment === 'stalled') return ['stalled', 'Held up'];
    if (o.fulfilment === 'delivered') return ['delivered', 'Delivered'];
    if (o.fulfilment === 'returned') return ['returned', 'Returned'];
    return ['in_progress', 'Working'];
  }
  const ORDER_STATUS_LABEL = { pending: 'Awaiting payment', detected: 'Payment seen, confirming', paid: 'Paid', expired: 'Window closed', cancelled: 'Cancelled', needs_review: 'Needs review', closed: 'Closed' };
  /** Fulfilment in words: every in-progress value (null, READY, AWAITING_ISSUER_FUNDS, SPENT) reads as one steady label. */
  function fulfilmentLabel(o) {
    const top = o.kind === 'deposit';
    if (o.fulfilment === 'delivered') return top ? 'Top-up credited' : 'Card opened';
    if (o.fulfilment === 'stalled') return `This ${top ? 'top-up' : 'card'} is held up`;
    if (o.fulfilment === 'returned') return 'Money returned to your balance';
    return top ? 'Top-up being carried out' : 'Card being opened';
  }
  // Why a STALLED order is held up, and who has to act.
  const REASONS = {
    ISSUER_REFUSED: { text: 'The provider refused it. A HyperCard application that gets re-reviewed moves on by itself; otherwise our team resolves it.', who: 'Our team (a re-reviewed HyperCard application moves on by itself)' },
    OUTCOME_UNCONFIRMED: { text: 'The provider may have acted and nobody can confirm it yet. Do NOT order the same thing again — contact support.', who: 'You: contact support. Do not order again.' },
    CARDHOLDER_NOT_APPROVED: { text: 'The cardholder is no longer approved by this provider. This clears by itself once they are approved again.', who: 'Nobody: it clears by itself' },
    PRODUCT_UNAVAILABLE: { text: 'This card product no longer opens cards. This clears by itself if the product comes back.', who: 'Nobody: it clears by itself' },
    CARD_NOT_ACTIVE: { text: 'The card being topped up is not active. This clears by itself once the card is active again.', who: 'Nobody: it clears by itself' },
    CANNOT_BE_CARRIED_OUT: { text: 'Our own attempt was refused before anything reached the provider. Our team resolves this.', who: 'Our team' },
  };
  const REASON_FALLBACK = { text: 'Our team follows this up. Contact support if it does not clear by itself.', who: 'Our team' };
  const reasonOf = (code) => REASONS[code] || REASON_FALLBACK;

  function orderEvents(o, createdMs) {
    const at = (m) => iso(createdMs + m * MIN);
    const top = o.kind === 'deposit';
    const owedText = `${o.instruction?.amount || o.payable} USDT on ${o.network}`;
    const ev = [{ title: top ? 'Top-up ordered' : 'Card ordered', desc: `card_order.status_updated · ${o.paymentSource === 'partner_balance' ? 'PAID from your balance' : `PENDING · awaiting ${owedText}`}`, time: at(0), tone: '' }];
    const push = (title, desc, m, tone = '') => ev.push({ title, desc, time: at(m), tone });
    if (o.status === 'pending') { push('Payment window closes', 'A payment arriving later is not matched to the order', 60, 'warning'); return ev; }
    if (o.status === 'detected') { push('Payment seen, confirming', `card_order.status_updated · DETECTED · ${o.received} USDT seen, waiting for the network`, 9, 'warning'); return ev; }
    if (o.status === 'expired') { push('Window closed', 'card_order.status_updated · EXPIRED · nothing found yet. A payment made inside the window can still be found.', 60, 'warning'); return ev; }
    if (o.status === 'cancelled') { push('Order cancelled', 'card_order.status_updated · CANCELLED', 10); return ev; }
    if (o.status === 'needs_review' || o.status === 'closed') {
      push('Payment received, needs review', `card_order.status_updated · NEEDS_REVIEW · received ${o.received} USDT of ${o.instruction.amount} USDT`, 40, 'warning');
      if (o.status === 'closed') push('Closed by our team', 'card_order.status_updated · CLOSED · closed as it stood', 60 * 26);
      return ev;
    }
    const paidAt = o.paymentSource === 'partner_balance' ? 0 : 12;
    push('Payment confirmed', o.paymentSource === 'partner_balance' ? 'Taken from your partner balance' : `card_order.status_updated · PAID · ${o.received} USDT received on ${o.network}`, paidAt, 'success');
    if (o.fulfilment === null) return ev;
    push(top ? 'Top-up being carried out' : 'Card being opened', 'card_order.status_updated · the platform carries the order out by itself', paidAt + 2, FINAL_FULFILMENTS.includes(o.fulfilment) || o.fulfilment === 'stalled' ? '' : 'warning');
    if (o.fulfilment === 'stalled' || o.fulfilment === 'returned') push(fulfilmentLabel({ ...o, fulfilment: 'stalled' }), `card_order.status_updated · STALLED · ${o.fulfilmentReason || 'CANNOT_BE_CARRIED_OUT'}`, paidAt + 20, 'danger');
    if (o.fulfilment === 'returned') push('Money returned to your balance', 'card_order.status_updated · RETURNED · our staff returned what you paid', 60 * 20);
    if (o.fulfilment === 'delivered') push(top ? 'Top-up credited' : 'Card opened', `card_order.status_updated · DELIVERED · ${o.amount} ${o.amountCurrency} on the card`, paidAt + (o.type === 'physical' ? 60 * 3 : 6), 'success');
    return ev;
  }

  const orderAddress = (network) => (network === 'TRON' ? `TUL${hex(31)}` : `0x${hex(40)}`);
  let orderSeq = 0;
  function addOrder(holder, { kind = 'issuance', product, amount = 10, status = 'paid', fulfilment = 'delivered', reason = null, source = 'partner_balance', network = 'TRON', ownFee = 0, received = null, memo = null, created, cardId = null, remark = null }) {
    orderSeq += 1;
    const issuer = ISSUERS.find((x) => x.name === holder.issuer);
    const q = quote({ kind, amount, product, ownFee, network });
    const crypto = source === 'order_address';
    const order = {
      id: `${hex(8)}-${hex(4)}-${hex(4)}-${hex(4)}-${hex(12)}`, requestId: `ord-${1795014319159 + orderSeq * 7919}-${hex(6)}`,
      kind, status, fulfilment: status === 'paid' ? fulfilment : null, fulfilmentReason: status === 'paid' && fulfilment === 'stalled' ? reason : null,
      paymentSource: source, network, cardholderId: holder.id, issuer: holder.issuer, providerKey: issuer.providerKey,
      productId: product.id, product: product.name, type: product.type, amount: String(amount), amountCurrency: product.currency,
      nameOnCard: kind === 'issuance' && issuer.nameOnCard === 'required' ? holder.name.toUpperCase() : null,
      remark: kind === 'deposit' ? remark : null,
      ...q, currency: 'USDT',
      received: crypto ? (received ?? (['paid', 'detected'].includes(status) ? q.payable : null)) : null,
      instruction: crypto ? { network, address: orderAddress(network), memo, amount: q.payable, currency: 'USDT', expiresAt: iso(created + 60 * MIN) } : null,
      created: iso(created), paidAt: status === 'paid' ? iso(created + (crypto ? 12 : 0) * MIN) : null, cardId,
    };
    order.events = orderEvents(order, created);
    order.updated = order.events[order.events.length - 1].time;
    orders.push(order);
    return order;
  }

  const CARD_STATUS = (k) => (k % 11 === 3 ? 'not_activated' : k % 13 === 8 ? 'closed' : k % 7 === 5 ? 'on_hold' : 'active');
  const withCards = cardholders.filter((h) => ['APPROVED', 'SUSPENDED'].includes(enrolmentStatus(h)));
  withCards.forEach((holder, i) => {
    const issuer = ISSUERS.find((x) => x.name === holder.issuer);
    const count = i % 4 === 0 ? 2 : 1;
    for (let n = 0; n < count; n += 1) {
      const product = issuer.products[(i + n) % 3 === 0 ? 1 : 0] || issuer.products[0];
      const created = new Date(holder.created).getTime() + (4 + n * 30) * 3600000;
      const card = {
        id: `${hex(8)}-${hex(4)}-${hex(4)}-${hex(4)}-${hex(12)}`, cardholderId: holder.id, issuer: holder.issuer, type: product.type, currency: product.currency,
        product: product.name, productId: product.id, last4: digits(4), bin: holder.issuer === 'Hypercard' ? '531993' : '477118',
        status: enrolmentStatus(holder) === 'SUSPENDED' ? 'on_hold' : CARD_STATUS(i + n), pending: null,
      };
      cards.push(card);
      const amount = [10, 50, 100, 250][(i + n) % 4];
      addOrder(holder, { product, amount, created, cardId: card.id, source: (i + n) % 2 ? 'order_address' : 'partner_balance', network: (i + n) % 3 ? 'TRON' : 'BSC', ownFee: (i + n) % 3 === 0 ? 10 : 0 });
      if ((i + n) % 3 === 1 && card.status === 'active') addOrder(holder, { kind: 'deposit', product, amount: 10 * ((i % 5) + 1), created: Math.min(created + 4 * DAY, NOW - (i + 1) * 3600000), cardId: card.id, remark: i % 2 ? 'Monthly allowance' : null });
    }
  });

  // Orders still waiting, in flight or needing attention (ago: minutes before the sample clock).
  const approved = cardholders.filter((h) => enrolmentStatus(h) === 'APPROVED');
  [
    { status: 'needs_review', source: 'order_address', network: 'BSC', received: '3', ago: 90 },
    { status: 'pending', source: 'order_address', network: 'TRON', ago: 18 },
    { status: 'paid', fulfilment: 'spent', ago: 40 },
    { status: 'paid', fulfilment: 'stalled', reason: 'ISSUER_REFUSED', physical: true, ago: 300 },
    { status: 'detected', source: 'order_address', network: 'BSC', amount: 100, ago: 9 },
    { status: 'paid', fulfilment: 'stalled', reason: 'OUTCOME_UNCONFIRMED', ago: 600 },
    { status: 'needs_review', source: 'order_address', network: 'TRON', received: '62.5', amount: 50, ago: 900 },
    { status: 'paid', fulfilment: 'returned', reason: 'CARD_NOT_ACTIVE', kind: 'deposit', ago: 1300 },
    { status: 'expired', source: 'order_address', network: 'TRON', kind: 'deposit', amount: 25, ago: 140, remark: 'October top-up' },
    { status: 'cancelled', source: 'order_address', network: 'TRON', ago: 1700 },
    { status: 'closed', source: 'order_address', network: 'BSC', received: '1.2', ago: 2400 },
    { status: 'paid', fulfilment: 'stalled', reason: 'CARD_NOT_ACTIVE', kind: 'deposit', ago: 200 },
    { status: 'paid', fulfilment: null, source: 'order_address', network: 'TRON', ago: 14 },
    { status: 'pending', source: 'order_address', network: 'BSC', kind: 'deposit', amount: 40, memo: '482913', ago: 31 },
  ].forEach((o, i) => {
    const holder = approved[(i * 5 + 3) % approved.length];
    const issuer = ISSUERS.find((x) => x.name === holder.issuer);
    const product = issuer.products[o.physical ? 1 : 0] || issuer.products[0];
    const card = o.kind === 'deposit' ? cards.find((c) => c.cardholderId === holder.id && c.status === 'active') : null;
    addOrder(holder, { ...o, kind: card ? 'deposit' : 'issuance', product, amount: o.amount || Math.max(10, Number(product.depositLimits.minInitialDeposit || 0)), cardId: card?.id || null, created: NOW - o.ago * MIN });
  });

  /* Card balances and transactions (GET /cards/{id}/balance, GET /cards/{id}/transactions) ----------------- */
  // Own seed, so adding them never changes the ids above.
  const r2 = seeded(907);
  const MERCHANTS = ['Amazon', 'Uber', 'Spotify', 'Carrefour', 'Emirates', 'Starbucks', 'Apple', 'Booking.com', 'Netflix', 'Shell'];
  cards.forEach((card) => {
    const loaded = orders.filter((o) => o.cardId === card.id && o.fulfilment === 'delivered').reduce((s, o) => s + Number(o.amount), 0);
    const txs = card.status === 'not_activated' ? [] : Array.from({ length: Math.floor(r2() * 6) }, (_, k) => {
      const amount = Math.round((3 + r2() * Math.max(5, loaded / 4)) * 100) / 100;
      return { id: `tx_${Math.floor(r2() * 1e10).toString(16)}`, merchant: MERCHANTS[Math.floor(r2() * MERCHANTS.length)], amount: String(amount), currency: card.currency, status: k === 0 && r2() > 0.5 ? 'pending' : 'settled', time: iso(NOW - (k * 1.7 + r2()) * DAY) };
    });
    let spent = 0;
    txs.forEach((t) => { if (spent + Number(t.amount) > loaded) t.status = 'declined'; else spent += Number(t.amount); });
    const held = txs.filter((t) => t.status === 'pending').reduce((s, t) => s + Number(t.amount), 0);
    card.transactions = txs;
    card.balance = { available: (loaded - spent).toFixed(2), ledger: (loaded - spent + held).toFixed(2), currency: card.currency, checkedAt: iso(NOW - 5 * MIN) };
  });

  orders.sort((a, b) => b.created.localeCompare(a.created));
  cardholders.sort((a, b) => b.created.localeCompare(a.created));

  /* Partner balance: prepaid USDT, one balance per network, spent instantly on orders paid "from balance" ------- */
  // Mirrors GET /cards/balance (items), GET /cards/balance/prefunding-address?network= and GET /cards/balance/statement.
  // The statement is built from the payments in below and every order paid from (or returned to) the balance.
  const wallets = [
    { network: 'TRON', currency: 'USDT', label: 'USDT on TRON', standard: 'TRC-20', balance: 0, lastMovementAt: null, prefunding: { address: `TQ${hex(32)}`, memo: null } },
    { network: 'BSC', currency: 'USDT', label: 'USDT on BSC', standard: 'BEP-20', balance: 0, lastMovementAt: null, prefunding: { address: `0x${hex(40)}`, memo: null } },
  ];
  const movements = [
    { time: iso(NOW - 70 * DAY), type: 'PREFUNDING_PAYMENT', network: 'TRON', amount: 15000, txId: hex(64) },
    { time: iso(NOW - 40 * DAY), type: 'PREFUNDING_PAYMENT', network: 'BSC', amount: 5000, txId: `0x${hex(64)}` },
    { time: iso(NOW - 33 * DAY), type: 'STAFF_ADJUSTMENT', network: 'TRON', amount: 25 },
    { time: iso(NOW - 20 * DAY), type: 'PREFUNDING_PAYMENT', network: 'TRON', amount: 10000, txId: hex(64) },
    ...orders.filter((o) => o.paymentSource === 'partner_balance' && o.paidAt).map((o) => ({ time: o.paidAt, type: 'ORDER_PAYMENT', network: o.network, amount: -Number(o.payable), orderId: o.id })),
    ...orders.filter((o) => o.fulfilment === 'returned').map((o) => ({ time: o.updated, type: 'ORDER_RETURN', network: o.network, amount: Number(o.payable), orderId: o.id })),
  ].sort((a, b) => a.time.localeCompare(b.time));
  movements.forEach((m) => {
    const w = wallets.find((x) => x.network === m.network);
    w.balance = Math.round((w.balance + m.amount) * 1e8) / 1e8;
    w.lastMovementAt = m.time;
    Object.assign(m, { direction: m.amount < 0 ? 'DEBIT' : 'CREDIT', amount: Math.abs(m.amount), after: w.balance, currency: 'USDT', id: `${hex(8)}-${hex(4)}-${hex(4)}-${hex(4)}-${hex(12)}`, txId: m.txId || null, orderId: m.orderId || null });
  });
  movements.reverse();
  // GET /cards/orders/payment-sources: PARTNER_BALANCE is enabled for this partner. With ['ORDER_ADDRESS'] alone,
  // "Pay from your balance" is off and Partner Balance leaves the menu.
  const paymentSources = ['ORDER_ADDRESS', 'PARTNER_BALANCE'];
  const balance = { enabled: paymentSources.includes('PARTNER_BALANCE'), paymentSources, wallets, movements, total: () => wallets.reduce((sum, w) => sum + w.balance, 0) };

  /* Webhook health for the card events -------------------------------------------- */
  const HOOK = 'https://api.theorangecard.com/hooks/cards';
  const webhooks = [
    { event: 'card_order.status_updated', endpoint: HOOK, delivered: 142, failed: 0, last: '2026-11-27T11:48:00Z', status: 'delivered' },
    { event: 'cardholder.status_updated', endpoint: HOOK, delivered: 61, failed: 2, last: '2026-11-27T10:05:00Z', status: 'retrying' },
    { event: 'card.status_updated', endpoint: HOOK, delivered: 38, failed: 0, last: '2026-11-27T09:40:00Z', status: 'delivered' },
    { event: 'card.activated', endpoint: HOOK, delivered: 27, failed: 0, last: '2026-11-26T18:22:00Z', status: 'delivered' },
    { event: 'card_deposit.status_updated', endpoint: HOOK, delivered: 54, failed: 0, last: '2026-11-27T08:15:00Z', status: 'delivered' },
    { event: 'card_transaction.updated', endpoint: HOOK, delivered: 912, failed: 0, last: '2026-11-27T11:57:00Z', status: 'delivered' },
  ];

  /* Cards: status words and the freeze request --------------------------------------- */
  const CARD_STATUS_LABEL = { not_activated: 'Being prepared', active: 'Active', on_hold: 'Frozen', closed: 'Closed' };
  /** Badge for a card: a freeze or unfreeze still waiting for the issuer reads as such. */
  function cardBadge(card) {
    if (card.pending) return window.Portal.badge('submitted', card.pending === 'on_hold' ? 'Freeze requested' : 'Unfreeze requested');
    return window.Portal.badge(card.status, CARD_STATUS_LABEL[card.status]);
  }
  const FREEZE_REASONS = [['lost', 'Lost'], ['stolen', 'Stolen'], ['fraud_review', 'Fraud Review'], ['customer_request', 'Customer Request'], ['compliance', 'Compliance'], ['other', 'Other']];

  /**
   * Small modal form (same look as Portal.confirm) with its own fields. onConfirm returns true to close.
   * Resolves true when confirmed, false when dismissed.
   */
  function formDialog({ title, body, confirmLabel, cancelLabel = 'Cancel', tone = 'primary', onConfirm }) {
    const { el, btn } = window.Portal;
    return new Promise((resolve) => {
      let result = false;
      const titleId = `form-${Math.random().toString(36).slice(2, 8)}`;
      const confirmBtn = btn(confirmLabel, { variant: tone === 'danger' ? 'danger' : 'primary', onClick: () => { if (onConfirm() === false) return; result = true; window.Portal.dialog.close(dialog); } });
      const dialog = el('dialog', { className: 'dialog', attrs: { 'aria-labelledby': titleId, role: 'alertdialog' } }, [
        el('div', { className: 'dialog__head' }, [el('h2', { className: 'dialog__title', text: title, attrs: { id: titleId } })]),
        el('div', { className: 'dialog__body stack' }, [].concat(body).filter(Boolean)),
        el('div', { className: 'dialog__foot' }, [btn(cancelLabel, { attrs: { 'data-dialog-close': '' } }), confirmBtn]),
      ]);
      dialog.addEventListener('close', () => { dialog.remove(); resolve(result); });
      document.body.appendChild(dialog);
      window.Portal.dialog.open(dialog);
      (dialog.querySelector('input, select') || confirmBtn).focus();
    });
  }

  /**
   * Freeze (PUT /cards/{id}/status { status: 'on_hold', reason }) or unfreeze ({ status: 'active' }).
   * The issuer answers SUBMITTED first; the card changes once the operation is applied (simulated here).
   * onChange runs when the request is sent and again when it is applied.
   */
  async function requestCardStatus(card, holder, onChange) {
    const { el, fmt } = window.Portal;
    const pan = `•••• ${card.last4}`;
    const freeze = card.status === 'active';
    if (freeze) {
      const reason = el('select', { className: 'select select--block', attrs: { id: 'freeze-reason' } }, [el('option', { text: 'Select a reason', attrs: { value: '' } }), ...FREEZE_REASONS.map(([v, t]) => el('option', { text: t, attrs: { value: v } }))]);
      let chosen = '';
      const ok = await formDialog({
        title: `Freeze card ${pan}?`, confirmLabel: 'Freeze card', cancelLabel: 'Keep active',
        body: [
          el('p', { text: 'This sends a request to the issuer to decline all future authorization attempts. You can unfreeze it later.' }),
          el('dl', { className: 'confirm__details' }, [['Cardholder', holder.name], ['Issuer', card.issuer], ['Card', `${fmt.humanize(card.type)} ${pan}`]].map(([k, v]) => el('div', {}, [el('dt', { text: k }), el('dd', { text: v })]))),
          el('div', { className: 'field' }, [el('label', { className: 'field__label', text: 'Reason', attrs: { for: 'freeze-reason' } }), reason]),
        ],
        onConfirm: () => { chosen = reason.value; return window.Portal.fieldError(reason, chosen ? '' : 'Choose why the card is frozen.'); },
      });
      if (!ok) return;
      card.freezeReason = chosen;
    }
    card.pending = freeze ? 'on_hold' : 'active';
    window.Portal.toast(freeze ? 'Freeze requested — waiting for the issuer' : 'Unfreeze requested — waiting for the issuer', { icon: freeze ? 'snowflake' : 'clock' });
    onChange?.();
    await window.Portal.request(null, { delay: 2200 });
    card.status = card.pending;
    card.pending = null;
    window.Portal.toast(freeze ? `Card ${pan} frozen` : `Card ${pan} unfrozen`, { icon: freeze ? 'snowflake' : 'check' });
    onChange?.();
  }

  /**
   * GET /cards/{id}/sensitive: full number, expiry and CVV. Sample values made from the card ID here; the real call is
   * throttled and audited, allowed while the card is ACTIVE or ON_HOLD, and the screen hides it again after 60 s.
   */
  const REVEAL_SECONDS = 60;
  const canReveal = (card) => card.status === 'active' || card.status === 'on_hold';
  function sensitiveOf(card) {
    let seed = [...card.id].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) % 2147483647, 7);
    const next = () => (seed = (seed * 16807) % 2147483647) % 10;
    const head = (networkOf(card.issuer) === 'mastercard' ? '5' : '4') + Array.from({ length: 11 }, next).join('');
    const pan = `${head}${card.last4}`.replace(/(\d{4})(?=\d)/g, '$1 ');
    const month = String((seed % 12) + 1).padStart(2, '0');
    return { pan, expiry: `${month}/${28 + (seed % 4)}`, cvv: String(100 + (seed % 900)) };
  }

  /** Card network ('visa' or 'mastercard') printed on an issuer's cards; used only for card artwork. */
  const networkOf = (issuer) => ISSUERS.find((i) => i.name === issuer)?.network || 'visa';

  /**
   * Issuer logo with a tooltip naming the issuer and its program. With `text`, returns the logo
   * followed by that text (use for table cells and labels); the tooltip covers both.
   */
  function issuerMark(name, { text = null, size = '' } = {}) {
    const issuer = ISSUERS.find((i) => i.name === name);
    const tip = issuer ? `${issuer.name} · ${issuer.program}` : name;
    const logo = window.Portal.el('img', { className: `issuer-logo${size ? ` issuer-logo--${size}` : ''}`, attrs: { src: issuer?.logo || '', alt: text === null ? `${name} logo` : '', width: '32', height: '20' } });
    if (text === null) return window.Portal.tip(window.Portal.el('span', { className: 'issuer-mark' }, [logo]), tip);
    return window.Portal.tip(window.Portal.el('span', { className: 'issuer-mark' }, [logo, text]), tip);
  }

  window.Portal.data = Object.assign(window.Portal.data || {}, {
    cards: {
      NOW, NETWORK_DECIMALS, INTERLACE_NETWORK_REFUSAL, GENDER, CARD_STATUS_LABEL, ORDER_STATUS_LABEL, FREEZE_REASONS,
      networkOf, issuerMark, quote, roundUp, stateOf, isMoving, chipOf, fulfilmentLabel, reasonOf,
      enrolmentInfo, enrolmentGroup, enrolmentOf, enrolmentStatus, cardBadge, requestCardStatus, formDialog, sensitiveOf, canReveal, REVEAL_SECONDS,
      issuers: ISSUERS, countries: COUNTRIES, cardholders, cards, orders, webhooks, balance,
    },
  });
})();
