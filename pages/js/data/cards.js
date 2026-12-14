/*
 * Sample card program data shared by Cardholders, Card orders and Issuers.
 * Deterministic so every reviewer sees the same data. Replace with GET /cards/issuers, /cardholders, /cards, /card-orders.
 * Interlace is connected with a key that lacks the CARDS scope, so Portal cannot read any of its records.
 * Card networks: Axys and Interlace issue Visa, Hypercard issues Mastercard. Each issuer is shown by its own
 * logo (card art in assets/issuers/), never by the network logo.
 */
(function () {
  'use strict';

  const NOW = Date.UTC(2026, 10, 27, 12);
  const DAY = 86400000;

  const ISSUERS = [
    {
      name: 'Axys', network: 'visa', logo: 'assets/issuers/axys.png', status: 'connected', program: 'Orange Visa Debit', currencies: ['USD', 'USDC'],
      lastWebhook: '2026-11-27T11:48:00Z', events: ['card_order.status_updated', 'cardholder.status_updated'],
      products: [
        { id: 'cp_axys_vv_usd', name: 'Visa Virtual USD', type: 'virtual', currency: 'USD', cardFee: '20' },
        { id: 'cp_axys_vp_usd', name: 'Visa Physical USD', type: 'physical', currency: 'USD', cardFee: '45' },
      ],
    },
    {
      name: 'Hypercard', network: 'mastercard', logo: 'assets/issuers/hypercard.png', status: 'connected', program: 'Orange Mastercard Prepaid', currencies: ['USD', 'AED', 'USDT'],
      lastWebhook: '2026-11-27T10:05:00Z', events: ['card_order.status_updated', 'cardholder.status_updated'],
      products: [
        { id: 'cp_hyper_mv_usd', name: 'Mastercard Virtual USD', type: 'virtual', currency: 'USD', cardFee: '20' },
        { id: 'cp_hyper_mp_usd', name: 'Mastercard Physical USD', type: 'physical', currency: 'USD', cardFee: '50' },
      ],
    },
    {
      name: 'Interlace', network: 'visa', logo: 'assets/issuers/interlace.png', status: 'needs_scope', program: 'Orange Travel Card', currencies: ['USD', 'USDC'],
      lastWebhook: null, events: [],
      products: [{ id: 'cp_interlace_vv_usd', name: 'Visa Virtual USD', type: 'virtual', currency: 'USD', cardFee: '15' }],
    },
  ];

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
  const FAILURES = [
    'Issuer rejected the order: shipping address could not be verified',
    'Issuer timeout while creating the card (no response after 30 s)',
    'Cardholder KYC was not verified when the order reached the issuer',
  ];

  function seeded(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; }
  const rand = seeded(2711);
  const hex = (n) => Array.from({ length: n }, () => Math.floor(rand() * 16).toString(16)).join('');
  const digits = (n) => Array.from({ length: n }, () => Math.floor(rand() * 10)).join('');
  const iso = (t) => new Date(t).toISOString();

  /* Cardholders ---------------------------------------------------------------- */
  const KYC = ['verified', 'verified', 'verified', 'verified', 'pending', 'verified', 'rejected', 'verified', 'pending'];

  function kycEvents(kyc, created) {
    const events = [{ title: 'Cardholder created', desc: 'KYC submitted to the issuer', time: iso(created), tone: '' }];
    if (kyc === 'pending') events.push({ title: 'KYC pending', desc: 'cardholder.status_updated · waiting for document review', time: iso(created + 20 * 60000), tone: 'warning' });
    if (kyc === 'verified') events.push({ title: 'KYC verified', desc: 'cardholder.status_updated · identity and address confirmed', time: iso(created + 3 * 3600000), tone: 'success' });
    if (kyc === 'rejected') events.push({ title: 'KYC rejected', desc: 'cardholder.status_updated · document expired', time: iso(created + 5 * 3600000), tone: 'danger' });
    return events;
  }

  const cardholders = PEOPLE.map(([first, last], i) => {
    const country = COUNTRIES[i % COUNTRIES.length];
    const issuer = i % 3 === 2 ? 'Hypercard' : 'Axys';
    const created = NOW - (2 + i * 2.6 + rand()) * DAY;
    const kyc = KYC[i % KYC.length];
    return {
      id: `ch_${hex(12)}`, first, last, name: `${first} ${last}`,
      email: `${first}.${last}@example.com`.toLowerCase(),
      phone: `${country.dial} ${digits(3)} ${digits(4)}`,
      country: country.code, issuer, kyc, status: 'active',
      dob: `${1970 + ((i * 7) % 30)}-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 27) + 1).padStart(2, '0')}`,
      nationality: country.code, birthCountry: country.code, gender: i % 2 ? 'female' : 'male',
      address: { line1: STREETS[i % STREETS.length], city: country.city, state: '', postal: country.postal, country: country.code },
      created: iso(created), events: kycEvents(kyc, created),
      // GET /cards/cardholders/{id} → enrolments: one per issuer the person was sent to.
      enrolments: [
        { issuer, status: { verified: 'approved', pending: 'pending', rejected: 'rejected' }[kyc], reason: kyc === 'rejected' ? 'DOCUMENT_EXPIRED' : null, message: kyc === 'rejected' ? 'The identity document has expired.' : null, created: iso(created) },
        ...(i % 5 === 1 ? [{ issuer: 'Interlace', status: 'error', reason: 'MISSING_SCOPE', message: 'The API key has no CARDS scope.', created: iso(created + 5000) }] : []),
      ],
    };
  });

  /* Cards and their orders ------------------------------------------------------- */
  // Mirrors GET /cards/orders: kind (issuance | top_up), payment status, fulfilment, payment source,
  // network and the amount breakdown. Amounts are strings, like the API.
  const cards = [];
  const orders = [];
  const FX = 0.015032;          // exchange fee on the funding, as a share of the amount
  const ISSUANCE_FEE = 19;      // service fee for a new card, USDT
  const DEPOSIT_FEE = 0.1023;   // service fee on the amount loaded, as a share
  const n8 = (v) => String(Number(v.toFixed(8)));

  /** Cost of an order in USDT, split the way the API returns it. */
  function quote({ kind, amount, cardFee = 0, ownFee = 0 }) {
    const funding = amount * (1 + FX);
    const providerShare = funding + (kind === 'issuance' ? Number(cardFee) : 0);
    const issuance = kind === 'issuance' ? ISSUANCE_FEE : 0;
    const deposit = amount * DEPOSIT_FEE;
    const owed = providerShare + issuance + deposit + Number(ownFee);
    return {
      funding: n8(funding), exchangeFee: n8(amount * FX), cardFee: kind === 'issuance' ? String(cardFee) : '0',
      providerShare: n8(providerShare), serviceIssuanceFee: String(issuance), serviceDepositFee: n8(deposit),
      partnerOwnFee: String(ownFee), owed: n8(owed),
    };
  }

  /**
   * Where the order stands for the partner: needs_attention (payment under review or the issuer refused it),
   * awaiting_payment, in_progress (paid, being carried out), completed (delivered) or cancelled.
   */
  function stateOf(o) {
    if (o.status === 'cancelled' || o.status === 'expired') return 'cancelled';
    if (o.status === 'in_review' || o.fulfilment === 'failed' || o.fulfilment === 'returned') return 'needs_attention';
    if (o.status === 'awaiting_payment') return 'awaiting_payment';
    return o.fulfilment === 'delivered' ? 'completed' : 'in_progress';
  }

  function orderEvents(o, createdMs) {
    const at = (m) => iso(createdMs + m * 60000);
    const top = o.kind === 'top_up';
    const ev = [{ title: top ? 'Top-up ordered' : 'Card ordered', desc: `card_order.status_updated · ${o.paymentSource === 'partner_balance' ? 'paid from your balance' : `awaiting ${o.owed} USDT on ${o.network}`}`, time: at(0), tone: '' }];
    if (o.status === 'awaiting_payment') { ev.push({ title: 'Payment window closes', desc: 'The address stops watching after 60 minutes', time: at(60), tone: 'warning' }); return ev; }
    if (o.status === 'in_review') { ev.push({ title: 'Payment received, under review', desc: `Received ${o.received} USDT of ${o.owed} USDT`, time: at(40), tone: 'warning' }); return ev; }
    if (o.status === 'cancelled') { ev.push({ title: 'Order cancelled', desc: 'card_order.status_updated · cancelled', time: at(10), tone: '' }); return ev; }
    ev.push({ title: 'Payment confirmed', desc: o.paymentSource === 'partner_balance' ? 'Taken from your partner balance' : `${o.owed} USDT received on ${o.network}`, time: at(o.paymentSource === 'partner_balance' ? 0 : 12), tone: 'success' });
    if (o.fulfilment === 'pending') return ev;
    ev.push({ title: top ? 'Funding the card' : 'Issuer is opening the card', desc: 'card_order.status_updated · processing', time: at(15), tone: o.fulfilment === 'processing' ? 'warning' : '' });
    if (o.fulfilment === 'failed') { ev.push({ title: 'Issuer refused the order', desc: 'card_order.status_updated · failed', time: at(30), tone: 'danger' }); return ev; }
    if (o.fulfilment === 'returned') { ev.push({ title: 'Money returned to your balance', desc: 'card_order.status_updated · returned', time: at(45), tone: 'danger' }); return ev; }
    if (o.type === 'physical' && o.fulfilment !== 'processing') ev.push({ title: 'Shipped', desc: 'card_order.status_updated · handed to courier', time: at(60 * 30), tone: o.fulfilment === 'shipped' ? 'warning' : '' });
    if (o.fulfilment === 'delivered') ev.push({ title: top ? 'Top-up credited' : 'Card opened', desc: `card_order.status_updated · delivered · ${o.amount} ${o.amountCurrency} on the card`, time: at(o.type === 'physical' ? 60 * 96 : 18), tone: 'success' });
    return ev;
  }

  let orderSeq = 0;
  function addOrder(holder, { kind = 'issuance', product, amount = 10, status = 'paid', fulfilment = 'delivered', source = 'partner_balance', network = 'TRON', ownFee = 0, received = null, created, cardId = null }) {
    const country = COUNTRIES.find((c) => c.code === holder.country);
    orderSeq += 1;
    const q = quote({ kind, amount, cardFee: product.cardFee, ownFee });
    const physical = product.type === 'physical';
    const order = {
      id: `${hex(8)}-${hex(4)}-${hex(4)}-${hex(4)}-${hex(12)}`, requestId: `ord-${1795014319159 + orderSeq * 7919}-${hex(6)}`,
      kind, status, fulfilment, paymentSource: source, network, cardholderId: holder.id, issuer: holder.issuer,
      productId: product.id, product: product.name, type: product.type, amount: String(amount), amountCurrency: product.currency,
      ...q, currency: 'USDT', received: received ?? (status === 'paid' ? q.owed : null),
      address: source === 'crypto' ? (network === 'TRON' ? `TUL${hex(31)}` : `0x${hex(40)}`) : null,
      remark: kind === 'top_up' ? `Top-up ORD-${1795018757911 + orderSeq}-${digits(3)}` : null,
      created: iso(created), paidAt: status === 'paid' ? iso(created + (source === 'crypto' ? 12 : 0) * 60000) : null, cardId,
      shipping: physical && kind === 'issuance' ? { line1: STREETS[COUNTRIES.indexOf(country)], city: country.city, postal: country.postal, country: country.code } : null,
      tracking: physical && ['shipped', 'delivered'].includes(fulfilment) && kind === 'issuance' ? `DHL${digits(10)}` : null,
      failure: fulfilment === 'failed' ? FAILURES[orderSeq % FAILURES.length] : fulfilment === 'returned' ? 'The issuer returned the money: the card was closed before the top-up arrived.' : null,
    };
    order.events = orderEvents(order, created);
    order.updated = order.events[order.events.length - 1].time;
    orders.push(order);
    return order;
  }

  cardholders.filter((h) => h.kyc === 'verified').forEach((holder, i) => {
    const issuer = ISSUERS.find((x) => x.name === holder.issuer);
    const count = i % 4 === 0 ? 2 : 1;
    for (let n = 0; n < count; n += 1) {
      const product = issuer.products[(i + n) % 3 === 0 ? 1 : 0];
      const created = new Date(holder.created).getTime() + (4 + n * 30) * 3600000;
      const card = {
        id: `${hex(8)}-${hex(4)}-${hex(4)}-${hex(4)}-${hex(12)}`, cardholderId: holder.id, issuer: holder.issuer, type: product.type, currency: product.currency,
        product: product.name, last4: digits(4), bin: holder.issuer === 'Hypercard' ? '531993' : '477118',
        status: (i + n) % 7 === 5 ? 'frozen' : 'active', limit: ['500.00', '1000.00', '2500.00'][(i + n) % 3],
      };
      cards.push(card);
      const amount = [10, 50, 100, 250][(i + n) % 4];
      addOrder(holder, { product, amount, created, cardId: card.id, source: (i + n) % 2 ? 'crypto' : 'partner_balance', network: (i + n) % 3 ? 'TRON' : 'BSC', ownFee: (i + n) % 3 === 0 ? 10 : 0 });
      if ((i + n) % 3 === 1) addOrder(holder, { kind: 'top_up', product, amount: 10 * ((i % 5) + 1), created: Math.min(created + 4 * DAY, NOW - (i + 1) * 3600000), cardId: card.id });
    }
  });

  // Orders still waiting, in flight or needing attention, newest first after sorting.
  const verified = cardholders.filter((h) => h.kyc === 'verified');
  [
    { status: 'in_review', fulfilment: 'pending', source: 'crypto', network: 'BSC', received: '3' },
    { status: 'awaiting_payment', fulfilment: 'pending', source: 'crypto', network: 'TRON' },
    { status: 'paid', fulfilment: 'processing' },
    { status: 'paid', fulfilment: 'failed', physical: true },
    { status: 'awaiting_payment', fulfilment: 'pending', source: 'crypto', network: 'BSC', amount: 100 },
    { status: 'paid', fulfilment: 'shipped', physical: true },
    { status: 'in_review', fulfilment: 'pending', source: 'crypto', network: 'TRON', received: '62.5', amount: 50 },
    { status: 'paid', fulfilment: 'returned', kind: 'top_up' },
    { status: 'awaiting_payment', fulfilment: 'pending', source: 'crypto', network: 'TRON', kind: 'top_up', amount: 25 },
    { status: 'cancelled', fulfilment: 'pending', source: 'crypto', network: 'TRON' },
  ].forEach((o, i) => {
    const holder = verified[(i * 5 + 3) % verified.length];
    const issuer = ISSUERS.find((x) => x.name === holder.issuer);
    const product = issuer.products[o.physical ? 1 : 0];
    const card = o.kind === 'top_up' ? cards.find((c) => c.cardholderId === holder.id) : null;
    addOrder(holder, { ...o, kind: card ? 'top_up' : 'issuance', product, amount: o.amount || 10, cardId: card?.id || null, created: NOW - (0.02 + i * 0.6) * DAY });
  });

  orders.sort((a, b) => b.created.localeCompare(a.created));
  cardholders.sort((a, b) => b.created.localeCompare(a.created));

  /* Partner balance: prepaid USDT wallets, spent instantly on orders paid "from balance" ------- */
  // Mirrors GET /cards/balance and GET /cards/balance/statement. The statement is built from the deposits
  // below and every order paid from the balance, so the balances always add up.
  const wallets = [
    { network: 'TRON', label: 'USDT on TRC-20', standard: 'TRC-20', address: `TQ${hex(32)}`, balance: 0, minDeposit: '10', confirmations: 20 },
    { network: 'BSC', label: 'USDT on BSC', standard: 'BEP-20', address: `0x${hex(40)}`, balance: 0, minDeposit: '10', confirmations: 15 },
  ];
  const movements = [
    { time: iso(NOW - 70 * DAY), kind: 'deposit', network: 'TRON', amount: 15000, reference: `0x${hex(64)}` },
    { time: iso(NOW - 40 * DAY), kind: 'deposit', network: 'BSC', amount: 5000, reference: `0x${hex(64)}` },
    { time: iso(NOW - 20 * DAY), kind: 'deposit', network: 'TRON', amount: 10000, reference: `0x${hex(64)}` },
    ...orders.filter((o) => o.paymentSource === 'partner_balance' && o.paidAt).flatMap((o) => [
      { time: o.paidAt, kind: o.kind === 'top_up' ? 'top_up' : 'card_order', network: o.network, amount: -Number(o.owed), reference: o.requestId, orderId: o.id },
      ...(o.fulfilment === 'returned' ? [{ time: o.updated, kind: 'refund', network: o.network, amount: Number(o.owed), reference: o.requestId, orderId: o.id }] : []),
    ]),
  ].sort((a, b) => a.time.localeCompare(b.time));
  movements.forEach((m) => {
    const w = wallets.find((x) => x.network === m.network);
    w.balance = Math.round((w.balance + m.amount) * 1e8) / 1e8;
    m.after = w.balance;
    m.id = `mv_${hex(10)}`;
  });
  movements.reverse();
  const balance = { enabled: true, wallets, movements, total: () => wallets.reduce((sum, w) => sum + w.balance, 0) };

  /* Webhook health for the two card events -------------------------------------------- */
  const webhooks = [
    { event: 'card_order.status_updated', endpoint: 'https://api.theorangecard.com/hooks/cards', delivered: 142, failed: 0, last: '2026-11-27T11:48:00Z', status: 'delivered' },
    { event: 'cardholder.status_updated', endpoint: 'https://api.theorangecard.com/hooks/cards', delivered: 61, failed: 2, last: '2026-11-27T10:05:00Z', status: 'retrying' },
  ];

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
    cards: { NOW, networkOf, issuerMark, quote, stateOf, issuers: ISSUERS, countries: COUNTRIES, cardholders, cards, orders, webhooks, balance },
  });
})();
