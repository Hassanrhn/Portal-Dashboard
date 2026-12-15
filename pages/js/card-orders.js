/*
 * Card orders: every new card and top-up the partner ordered, paid or not (GET /cards/orders).
 * KPIs, state tabs (Needs attention · Awaiting payment · In progress · Completed · All, grouped client-side by
 * stateOf in data/cards.js), issuer filter and a table with what lands on the card, what it costs and how it was paid.
 * Order drawer: state banner (held-up orders say why and who acts), cardholder + card boxes, the money, the cost
 * breakdown, remark, timeline and IDs. Cancel needs CANCEL typed and only applies before any money is seen.
 * New order drawer: cardholder → product (or card to top up) → amount within the product's limits → how to pay →
 * network → your own fee, with the indicative quote; orders paid at their own address then show the Pay step
 * (exact amount, the order's address and memo, the window countdown). There is no retry: a paid order is carried
 * out by the platform itself.
 * Deep links: ?state=needs_attention&issuer=Axys&q=…, ?order=<publicId>, ?new=1&cardholder=<id>
 * (from the Cardholders drawer) and ?new=1&card=<id> (top up that card).
 * The Card program page (card-program.html?issuer=…) reuses this file for one issuer: its orders section carries
 * data-orders-locked, so the KPIs and the table count that issuer only, and the issuer column and filter go away.
 */
(function () {
  'use strict';

  const Portal = window.Portal;
  const { el, btn, iconEl, fmt } = Portal;
  const {
    NOW, INTERLACE_NETWORK_REFUSAL, issuerMark, quote, stateOf, isMoving, chipOf, fulfilmentLabel, reasonOf, enrolmentStatus, formDialog,
    issuers, cardholders, cards, orders, balance, ORDER_STATUS_LABEL,
  } = Portal.data.cards;
  const $ = (s, scope = document) => scope.querySelector(s);

  const STATES = ['needs_attention', 'awaiting_payment', 'in_progress', 'completed', 'all'];
  const STATE_LABEL = { needs_attention: 'Needs attention', awaiting_payment: 'Awaiting payment', in_progress: 'In progress', completed: 'Completed', cancelled: 'Cancelled' };
  const AMOUNT = /^\d{1,9}(\.\d{1,8})?$/;        // at most 8 decimals, like the API
  const CENTS = /^\d{1,9}(\.\d{1,2})?$/;         // Interlace prices to the cent
  const CENTS_MESSAGE = 'Use whole cents — at most two decimals, like 25 or 25.50.';
  const INTERLACE_MIN = 0.5;
  const FEE = /^\d{1,5}(\.\d{1,6})?$/;
  const READ_EVERY_S = 15;                        // the pay step re-reads a moving order this often
  const NETWORKS = {
    TRON: { label: 'USDT on TRON', chain: 'TRON (TRC-20)', desc: 'TRON: lowest fees, usually confirms in about a minute. 6 decimal places.' },
    BSC: { label: 'USDT on BSC', chain: 'BNB Smart Chain (BEP-20)', desc: 'BNB Smart Chain: low fees, fast confirmation. 18 decimal places.' },
  };
  const NO_BALANCE = 'You pay each order at its own address. A prepaid partner balance is not enabled for your account — ask us if you would like one.';

  const filters = { q: '', state: 'needs_attention', issuer: '', kind: '' };
  const params = new URLSearchParams(window.location.search);
  if (STATES.includes(params.get('state'))) filters.state = params.get('state');
  if (issuers.some((i) => i.name === params.get('issuer'))) filters.issuer = params.get('issuer');
  if (params.get('q')) filters.q = params.get('q').slice(0, 80);
  // Card program page: one issuer, fixed by the URL.
  const locked = Boolean(document.querySelector('[data-orders-locked]'));
  if (locked && !filters.issuer) filters.issuer = issuers[0].name;
  const scoped = (list) => (locked ? list.filter((x) => x.issuer === filters.issuer) : list);
  // Land on "All" when nothing needs attention, so the page never opens on an empty table.
  if (!params.get('state') && !scoped(orders).some((o) => stateOf(o) === 'needs_attention')) filters.state = 'all';

  const holderOf = (order) => cardholders.find((h) => h.id === order.cardholderId);
  const cardOf = (order) => cards.find((c) => c.id === order.cardId);
  const issuerOf = (name) => issuers.find((i) => i.name === name);
  const issuerLabel = (issuer, text = issuer) => issuerMark(issuer, { text });
  const usdt = (v) => `${v} USDT`;
  const masked = (card) => (card ? `${card.bin}******${card.last4}` : 'Not opened yet');
  /** Short state chip (Awaiting payment, Confirming, Window closed, Held up, In review, Delivered, Returned, Cancelled, Closed). */
  const stateBadge = (o) => Portal.badge(...chipOf(o));
  const kindLabel = (o) => (o.kind === 'deposit' ? 'Top-up' : 'New card');
  const thing = (o) => (o.kind === 'deposit' ? 'top-up' : 'card');
  const toSend = (o) => o.instruction?.amount || o.payable;
  const nowIso = () => new Date(NOW).toISOString();
  const randomHex = (bytes) => Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, '0')).join('');
  const uuid = () => { const h = randomHex(16); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`; };
  const walletOf = (network) => balance.wallets.find((w) => w.network === network);
  const orderable = () => cardholders.filter((h) => enrolmentStatus(h) === 'APPROVED' && issuerOf(h.issuer).status === 'connected');
  const supportLink = (primary = false) => el('a', { className: `btn${primary ? ' btn--primary' : ''}`, attrs: { href: 'support.html' } }, [iconEl('support'), 'Contact support']);

  /* KPIs ------------------------------------------------------------------------------ */
  function renderKpis() {
    const mine = scoped(orders);
    const myCards = scoped(cards);
    const count = (state) => mine.filter((o) => stateOf(o) === state).length;
    const delivered = mine.filter((o) => o.fulfilment === 'delivered');
    const live = myCards.filter((c) => c.status === 'active').length;
    const awaiting = mine.filter((o) => stateOf(o) === 'awaiting_payment');
    const set = (key, value, meta) => { $(`[data-kpi="${key}"]`).textContent = value; $(`[data-kpi-meta="${key}"]`).textContent = meta; };
    set('live', fmt.count(live), `${myCards.filter((c) => c.status === 'on_hold').length} frozen · ${myCards.filter((c) => c.status === 'not_activated').length} being prepared`);
    set('loaded', `${fmt.count(delivered.reduce((sum, o) => sum + Number(o.amount), 0))} USD`, `${delivered.length} orders delivered`);
    set('progress', fmt.count(count('in_progress')), `${mine.filter((o) => stateOf(o) === 'in_progress').reduce((s, o) => s + Number(o.amount), 0)} USD on its way`);
    set('awaiting', fmt.count(awaiting.length), `${fmt.money(awaiting.reduce((s, o) => s + Number(toSend(o)), 0))} USDT to collect`);
    const review = mine.filter((o) => o.status === 'needs_review').length;
    const held = mine.filter((o) => o.status === 'paid' && o.fulfilment === 'stalled').length;
    set('attention', fmt.count(count('needs_attention')), count('needs_attention') ? `${review} in review · ${held} held up` : 'All clear');
    $('[data-kpi-card="attention"]').classList.toggle('kpi--alert', count('needs_attention') > 0);
  }
  Portal.lazy.register('card-order-kpis', { fetch: () => Portal.request(orders), render: renderKpis });

  /* Table ----------------------------------------------------------------------------- */
  function actionFor(o) {
    const state = stateOf(o);
    const open = (label, variant, run = openOrder) => btn(label, { size: 'sm', variant, onClick: (e) => { e.stopPropagation(); run(o); } });
    // Held-up and in-review orders open on the reason and who acts; there is no retry to press.
    if (state === 'needs_attention') return open('Resolve', 'danger');
    if (o.status === 'pending') return open('Pay', undefined, (x) => payStep(x));
    return open('Details', 'ghost');
  }

  const table = Portal.dataTable($('[data-table]'), {
    pageSize: 12,
    onRowClick: openOrder,
    rowLabel: (o) => `${kindLabel(o)} order for ${holderOf(o).name}`,
    empty: emptyState(),
    columns: [
      { label: 'State', filter: { type: 'options', value: (o) => chipOf(o)[1] }, render: (o) => el('span', { className: 'co-state' }, [stateBadge(o), el('span', { className: 'cell-sub', text: kindLabel(o) })]) },
      { label: 'Cardholder', filter: { type: 'text', value: (o) => `${holderOf(o).name} ${holderOf(o).email}`, placeholder: 'Name or email' }, render: (o) => holderOf(o).name },
      { label: 'Issuer', filter: { type: 'options', value: (o) => o.issuer }, render: (o) => issuerMark(o.issuer) },
      { label: 'Card / product', filter: { type: 'text', value: (o) => `${o.product} ${cardOf(o)?.last4 || ''}` }, render: (o) => el('span', {}, [el('span', { className: cardOf(o) ? 'u-mono' : 'u-muted', text: cardOf(o) ? `•••• ${cardOf(o).last4}` : 'Not opened yet' }), el('span', { className: 'cell-sub', text: o.product })]) },
      { label: 'Onto the card', num: true, filter: { type: 'number', value: (o) => Number(o.amount) }, render: (o) => el('span', { className: 'u-num', text: `${o.amount} ${o.amountCurrency}` }) },
      { label: 'Cost', num: true, filter: { type: 'number', value: (o) => Number(toSend(o)) }, render: (o) => el('span', { className: 'u-num', text: usdt(toSend(o)) }) },
      { label: 'Paid via', filter: { type: 'options', value: (o) => (o.paymentSource === 'partner_balance' ? 'From balance' : 'Order address') }, render: (o) => el('span', {}, [o.paymentSource === 'partner_balance' ? 'From balance' : 'Order address', el('span', { className: 'cell-sub', text: o.network })]) },
      { label: 'Ordered', num: true, filter: { type: 'date', value: (o) => o.created }, render: (o) => el('span', { className: 'u-muted', text: new Date(o.created).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }), attrs: { title: fmt.dateTime(o.created) } }) },
      { label: 'Action', render: actionFor },
    ].filter((c) => !(locked && c.label === 'Issuer')),
  });

  function emptyState() {
    if (filters.state === 'needs_attention') return { icon: 'check-circle', title: 'Nothing needs your attention', text: 'Orders in review and held-up orders show up here.' };
    if (filters.state === 'awaiting_payment') return { icon: 'wallet', title: 'Nothing to pay', text: 'Orders paid at their own address wait here until the money arrives.' };
    if (filters.state === 'all' && !filters.q && (locked || !filters.issuer) && !filters.kind) return { icon: 'cards', title: 'No orders yet', text: "Order a card from a cardholder's profile, or top one up from its card." };
    return { icon: 'search', title: 'No card orders match these filters', text: 'Try another tab or issuer, or clear the filters.', action: btn('Clear filters', { onClick: clearFilters }) };
  }

  function matches(o, { ignoreState = false } = {}) {
    const q = filters.q.trim().toLowerCase();
    const h = holderOf(o);
    // Direct lookup: order or request id, cardholder id, issued card id, name, email or last 4.
    return (!q || [o.id, o.requestId, o.cardholderId, o.cardId || '', h.name, h.email, cardOf(o)?.last4 || ''].some((v) => v.toLowerCase().includes(q)))
      && (ignoreState || filters.state === 'all' || stateOf(o) === filters.state)
      && (!filters.issuer || o.issuer === filters.issuer)
      && (!filters.kind || o.kind === filters.kind);
  }

  function apply() {
    const base = orders.filter((o) => matches(o, { ignoreState: true }));
    document.querySelectorAll('[data-count]').forEach((node) => {
      const state = node.dataset.count;
      node.textContent = fmt.count(state === 'all' ? base.length : base.filter((o) => stateOf(o) === state).length);
    });
    table.setEmpty(emptyState());
    table.setRows(base.filter((o) => filters.state === 'all' || stateOf(o) === filters.state));
    $('[data-clear]').hidden = !(filters.q || (filters.issuer && !locked) || filters.kind);
  }

  function syncControls() {
    $('[data-filter="q"]').value = filters.q;
    if ($('[data-filter="issuer"]')) $('[data-filter="issuer"]').value = filters.issuer;
    if ($('[data-filter="kind"]')) $('[data-filter="kind"]').value = filters.kind;
    $('[data-filter="state"]').portalSelect?.(filters.state);
  }

  function clearFilters() {
    Object.assign(filters, { q: '', issuer: locked ? filters.issuer : '', kind: '' });
    syncControls();
    apply();
  }

  let searchTimer;
  $('[data-filter="q"]').addEventListener('input', (event) => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => { filters.q = event.target.value; apply(); }, 150);
  });
  ['issuer', 'kind'].forEach((key) => $(`[data-filter="${key}"]`)?.addEventListener('change', (event) => { filters[key] = event.target.value; apply(); }));
  $('[data-filter="state"]').addEventListener('segmented:change', (event) => { filters.state = event.detail.value; apply(); });
  $('[data-clear]').addEventListener('click', clearFilters);
  $('[data-refresh]').addEventListener('click', async (event) => {
    event.currentTarget.setAttribute('aria-busy', 'true');
    await Portal.request(orders, { delay: 500 });
    event.currentTarget.removeAttribute('aria-busy');
    renderKpis();
    apply();
    Portal.toast('Card orders refreshed');
  });

  $('[data-export]')?.addEventListener('click', () => {
    const up = (v) => (v ? String(v).toUpperCase() : '');
    Portal.downloadCsv('card-orders.csv', [
      { label: 'public_id', value: (o) => o.id }, { label: 'request_id', value: (o) => o.requestId },
      { label: 'type', value: (o) => up(o.kind) }, { label: 'status', value: (o) => up(o.status) },
      { label: 'fulfilment', value: (o) => up(o.fulfilment) }, { label: 'fulfilment_reason', value: (o) => o.fulfilmentReason || '' },
      { label: 'payment_source', value: (o) => up(o.paymentSource) },
      { label: 'provider_key', value: (o) => o.providerKey }, { label: 'network', value: (o) => o.network },
      { label: 'cardholder_id', value: (o) => o.cardholderId }, { label: 'card_id', value: (o) => o.cardId || '' },
      { label: 'requested_amount', value: (o) => o.amount }, { label: 'requested_currency', value: (o) => o.amountCurrency },
      { label: 'provider_share', value: (o) => o.providerShare }, { label: 'service_issuance_fee', value: (o) => o.serviceIssuanceFee || '' },
      { label: 'service_deposit_fee', value: (o) => o.serviceDepositFee }, { label: 'partner_own_fee', value: (o) => o.partnerOwnFee || '' },
      { label: 'owed_amount', value: (o) => o.owed }, { label: 'received_amount', value: (o) => o.received || '' },
      { label: 'paid_at', value: (o) => o.paidAt || '' }, { label: 'created_at', value: (o) => o.created },
    ], table.rows);
  });

  Portal.lazy.register('card-orders', {
    fetch: () => Portal.request(orders),
    render: () => { syncControls(); apply(); },
  });

  /* Shared drawer pieces -------------------------------------------------------------- */
  const kv = (pairs) => el('dl', { className: 'kv' }, pairs.filter(Boolean).flatMap(([k, v]) => [el('dt', { text: k }), el('dd', {}, [v])]));
  const section = (title, children, aside) => el('section', { className: 'drawer__section' }, [
    aside ? el('div', { className: 'field__row' }, [el('h3', { className: 'drawer__section-title', text: title }), aside]) : el('h3', { className: 'drawer__section-title', text: title }),
    ...children,
  ]);
  /** Label/amount rows; a row with `total` is set apart as the sum. */
  const sums = (rows) => el('dl', { className: 'co-sums' }, rows.filter(Boolean).map(([k, v, opts = {}]) => el('div', { className: `co-sums__row${opts.total ? ' co-sums__row--total' : ''}${opts.sub ? ' co-sums__row--sub' : ''}` }, [el('dt', { text: k }), el('dd', { className: 'u-num', text: v })])));

  /** The quote as GET …/funding-quote and …/deposit-quote return it, plus your own fee and what to send. */
  function quoteRows(q, kind, currency, network, cardBalance = null) {
    const issuance = kind === 'issuance';
    return [
      ['Funding the card', usdt(q.depositCost)],
      ["Includes the provider's exchange fee", usdt(q.depositFee), { sub: true }],
      issuance && q.issuanceFee ? ['Issuance fee', usdt(q.issuanceFee)] : null,
      issuance ? ['Service fee — issuance', usdt(q.serviceIssuanceFee)] : null,
      [`Service fee — deposit (${q.serviceDepositPercent}%)`, usdt(q.serviceDepositFee)],
      ['Platform total', usdt(q.total)],
      q.partnerOwnFee ? ['Your own fee', usdt(q.partnerOwnFee)] : null,
      [`Total to send ≈ (${network}, ${q.payableDecimals} places, rounded up)`, usdt(q.payable), { total: true }],
      [issuance ? 'Lands on the card' : 'Added to the card', `${q.credited} ${currency}`],
      cardBalance !== null ? ['Card balance after', `${fmt.money(Number(cardBalance) + Number(q.credited))} ${currency}`] : null,
    ];
  }

  function field(id, labelText, control, help) {
    return el('div', { className: 'field' }, [
      el('label', { className: 'field__label', text: labelText, attrs: { for: id } }),
      control,
      help && el('p', { className: 'field__help', text: help }),
    ]);
  }

  function timeline(events) {
    return el('ol', { className: 'timeline' }, events.map((e) => el('li', { className: `timeline__item${e.tone ? ` timeline__item--${e.tone}` : ''}` }, [
      el('span', { className: 'timeline__dot', attrs: { 'aria-hidden': 'true' } }),
      el('span', {}, [el('p', { className: 'timeline__title', text: e.title }), el('p', { className: 'timeline__desc', text: e.desc })]),
      el('time', { className: 'timeline__time', text: fmt.dateTime(e.time), attrs: { datetime: e.time } }),
    ])));
  }

  /* Order detail drawer --------------------------------------------------------------- */
  const note = (tone, icon, title, ...rest) => el('div', { className: `note${tone ? ` note--${tone}` : ''} co-banner` }, [iconEl(icon), el('div', {}, [el('b', { text: title }), ...rest])]);

  function banner(o) {
    if (o.status === 'needs_review' || o.status === 'closed') {
      return note('warning', 'alert', o.status === 'closed' ? 'Closed by our team' : 'Our team is checking this order',
        el('p', { text: o.status === 'closed'
          ? 'A person on our side closed this order as it stood. It moves again only if money arrives after the close, inside the window. Do not pay again.'
          : 'Something arrived but it did not settle the order by itself, usually a different amount than the one asked for, or two separate payments. Do not pay again. Someone on our side resolves it, and the order moves on its own once they do.' }),
        sums([['Asked for', usdt(toSend(o))], ['Received', usdt(o.received || '0')]]));
    }
    if (o.status === 'paid' && o.fulfilment === 'stalled') {
      const r = reasonOf(o.fulfilmentReason);
      const unconfirmed = o.fulfilmentReason === 'OUTCOME_UNCONFIRMED';
      return note('danger', 'x-circle', fulfilmentLabel(o),
        el('p', { text: r.text }),
        unconfirmed ? el('p', { className: 'co-stress', text: `Do NOT order this ${thing(o)} again — contact support.` }) : null,
        sums([['Why it is held up', o.fulfilmentReason || 'Not given'], ['Who acts', r.who]]),
        el('p', { className: 't-meta', text: 'Your money is not lost — this order still ends up either carried out or returned to your balance.' }));
    }
    if (o.fulfilment === 'returned') return note('', 'info', 'Money returned to your balance', el('p', { text: `Our staff returned what you paid to your partner balance on ${o.network}. This order is finished and can no longer be spent.` }));
    if (o.status === 'pending') return note('warning', 'clock', 'Waiting for the payment', el('p', { text: `Send exactly ${usdt(toSend(o))} on ${o.network} to the order's own address. The order starts by itself once it arrives.` }));
    if (o.status === 'detected') return note('warning', 'clock', 'Payment seen, confirming', el('p', { text: 'Something arrived and the network has not confirmed it yet. Do not pay again: the order moves on by itself.' }));
    if (o.status === 'expired') return note('warning', 'clock', 'Window closed', el('p', { text: 'The payment window closed without anything being found in it. That is not proof nobody paid — a payment made inside the window can still be found. If you already sent it, leave this open rather than paying again.' }));
    if (o.status === 'cancelled') return note('', 'info', 'Order cancelled', el('p', { text: `This order is final and cannot be paid. Create a new one if you still want the ${thing(o)}.` }));
    return el('div', { className: 'note note--success co-banner co-banner--center' }, [iconEl('check-circle'), el('div', {}, [
      el('b', { text: o.fulfilment === 'delivered' ? fulfilmentLabel(o) : 'Payment confirmed' }),
      el('p', { text: o.fulfilment === 'delivered'
        ? `Paid ${o.paymentSource === 'partner_balance' ? 'from your partner balance' : `in full on ${o.network}`}. Nothing further is owed.`
        : `${fulfilmentLabel(o)}. There is nothing to press: the platform carries the order out by itself.` }),
    ])]);
  }

  function personBoxes(o) {
    const h = holderOf(o);
    const card = cardOf(o);
    const box = (title, main, sub, link) => el('div', { className: 'co-box' }, [el('p', { className: 'co-box__title', text: title }), el('p', { className: 'co-box__main', text: main }), sub ? el('p', { className: 'co-box__sub', text: sub }) : null, link]);
    return el('div', { className: 'co-boxes' }, [
      box('Cardholder', h.name, h.email, el('a', { className: 'inline-link', attrs: { href: `cardholders.html?cardholder=${encodeURIComponent(h.id)}` } }, ['Open profile', iconEl('arrow-right')])),
      box(o.kind === 'deposit' ? 'Card topped up' : 'Card / product', masked(card), `${o.product} · ${fmt.humanize(o.type)} · ${o.amountCurrency}`,
        card ? el('a', { className: 'inline-link', attrs: { href: `cardholders.html?cardholder=${encodeURIComponent(h.id)}` } }, ['Open card', iconEl('arrow-right')]) : null),
    ]);
  }

  function detailBody(o) {
    const fromBalance = o.paymentSource === 'partner_balance';
    const ins = o.instruction;
    return [
      el('div', { className: 'co-tags' }, [Portal.badge(o.kind === 'deposit' ? 'open' : 'draft', kindLabel(o)), stateBadge(o), Portal.badge('draft', fromBalance ? 'From balance' : `Address · ${o.network}`)]),
      el('div', { className: 'amount-hero' }, [
        el('span', { className: 'amount-hero__value', text: `${o.amount} ${o.amountCurrency}` }),
        el('span', { className: 'amount-hero__currency', text: o.kind === 'deposit' ? 'onto a card' : 'on a new card' }),
      ]),
      banner(o),
      personBoxes(o),
      section('The money', [sums([
        [o.kind === 'deposit' ? 'Added to the card' : 'Opening balance', `${o.amount} ${o.amountCurrency}`],
        [fromBalance ? 'Taken from your balance' : 'Paid in total', usdt(toSend(o))],
        fromBalance ? null : ['Received', o.received && Number(o.received) ? usdt(o.received) : 'Nothing yet'],
        ['Paid on', fromBalance ? `Partner balance · ${o.network}` : o.network],
        ['Payment', ORDER_STATUS_LABEL[o.status]],
        o.status === 'paid' ? ['Fulfilment', fulfilmentLabel(o)] : null,
      ])]),
      section('Cost breakdown', [sums(quoteRows(o, o.kind, o.amountCurrency, o.network))]),
      o.nameOnCard ? section('Name on card', [el('p', { className: 'u-mono co-remark', text: o.nameOnCard })]) : null,
      o.remark ? section('Remark sent to the provider', [el('p', { className: 'u-mono co-remark', text: o.remark })]) : null,
      section('Timeline', [timeline(o.events)], el('a', { className: 'btn btn--ghost btn--sm', attrs: { href: 'webhooks.html' } }, ['Webhooks', iconEl('arrow-right')])),
      kv([
        ['Ordered', fmt.dateTime(o.created)],
        o.paidAt ? ['Paid', fmt.dateTime(o.paidAt)] : null,
        ins?.expiresAt ? ['Payment window closes', fmt.dateTime(ins.expiresAt)] : null,
        ['Last change', fmt.dateTime(o.updated)],
      ]),
      section('Reference — click any value to copy', [kv([
        ['Order', Portal.copyable(o.id)],
        ['Your request ID', Portal.copyable(o.requestId)],
        ['Cardholder', Portal.copyable(o.cardholderId)],
        o.cardId ? ['Card', Portal.copyable(o.cardId)] : null,
        ['Product', Portal.copyable(o.productId)],
        ins ? ['Payment address', Portal.copyable(ins.address)] : null,
        ins?.memo ? ['Memo', Portal.copyable(ins.memo)] : null,
        ['Issuer', issuerLabel(o.issuer)],
      ])]),
    ];
  }

  function actionsFor(o, drawer) {
    const actions = [];
    if (o.status === 'needs_review' || o.status === 'closed') actions.push(supportLink());
    if (o.status === 'paid' && o.fulfilment === 'stalled') actions.push(supportLink(o.fulfilmentReason === 'OUTCOME_UNCONFIRMED'));
    // Cancel only while no money has been seen against the order.
    if (o.status === 'pending' || o.status === 'expired') actions.push(btn('Cancel order', { variant: 'danger', onClick: () => cancelOrder(o, drawer) }));
    if (['pending', 'detected', 'expired'].includes(o.status) && o.instruction) actions.push(btn('Show payment details', { variant: 'primary', onClick: () => payStep(o, drawer) }));
    return [btn('Close', { attrs: { 'data-dialog-close': '' } }), el('span', { className: 'toolbar__spacer' }), ...actions];
  }

  function showOrder(o, drawer) {
    drawer.setTitle(`${o.amount} ${o.amountCurrency} ${o.kind === 'deposit' ? 'onto a card' : 'on a new card'}`);
    drawer.setSubtitle(`${holderOf(o).name} · ${fmt.dateTime(o.created)}`);
    drawer.setBody(detailBody(o));
    drawer.setFooter(actionsFor(o, drawer));
  }

  function openOrder(o) {
    if (o.status === 'pending' && o.instruction) { payStep(o); return; }   // unpaid: the payment steps first
    const drawer = Portal.drawer.open({ title: '', subtitle: `${holderOf(o).name} · ${fmt.dateTime(o.created)}`, leading: issuerMark(o.issuer, { size: 'lg' }) });
    showOrder(o, drawer);
  }

  const touch = (o, event) => { o.events.push(event); o.updated = event.time; };
  const refreshAll = () => { renderKpis(); apply(); };

  /** POST /cards/orders/{id}/cancel behind a typed confirmation. */
  async function cancelOrder(o, drawer) {
    const typed = el('input', { className: 'input', attrs: { id: 'co-cancel-word', placeholder: 'CANCEL', autocomplete: 'off', spellcheck: 'false', maxlength: '10' } });
    const ok = await formDialog({
      title: 'Cancel this order?', tone: 'danger', confirmLabel: 'Cancel order', cancelLabel: 'Keep the order',
      body: [
        el('dl', { className: 'confirm__details' }, [['Type', kindLabel(o)], ['Amount to send', usdt(toSend(o))], ['Network', NETWORKS[o.network]?.chain || o.network]]
          .map(([k, v]) => el('div', {}, [el('dt', { text: k }), el('dd', { text: v })]))),
        el('div', { className: 'note note--warning' }, [iconEl('alert'), el('div', {}, [
          el('b', { text: 'If you have already sent the money, do not cancel' }),
          el('ul', { className: 'co-list' }, [
            el('li', { text: 'Cancelling is refused once a payment has been seen — so if your money has already arrived, this simply will not go through, and that is the safe outcome.' }),
            el('li', { text: 'If a payment lands while you cancel, the order goes to Needs review instead, and someone on our side has to sort it out by hand.' }),
            el('li', { text: 'A cancelled order is final. It cannot be reopened or paid.' }),
          ]),
        ])]),
        el('p', { text: 'Only cancel if you have not sent the payment, or you chose the wrong amount or network and want to start again.' }),
        field('co-cancel-word', 'Type CANCEL to confirm', typed),
      ],
      onConfirm: () => Portal.fieldError(typed, typed.value.trim() === 'CANCEL' ? '' : 'Type CANCEL in capitals to confirm.'),
    });
    if (!ok) return;
    await Portal.request(null, { delay: 500 });
    // The answer is CANCELLED, or NEEDS_REVIEW when a payment landed during the cancel.
    o.status = 'cancelled';
    touch(o, { title: 'Order cancelled', desc: 'card_order.status_updated · CANCELLED · from Portal by pocket@pocket.com', time: nowIso(), tone: '' });
    showOrder(o, drawer);
    refreshAll();
    Portal.toast('Order cancelled');
  }

  /* Pay step: exact amount, the order's address (and memo), payment window ------------------ */
  const clock = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

  function payStep(o, existing) {
    const drawer = existing || Portal.drawer.open({ title: 'Pay for the order', subtitle: holderOf(o).name });
    const ins = o.instruction;
    const opened = Date.now();
    const left = () => (ins.expiresAt ? new Date(ins.expiresAt).getTime() - NOW - (Date.now() - opened) : null);
    const step = (n, title, aside, children, tone = '') => el('section', { className: `co-step${tone ? ` co-step--${tone}` : ''}` }, [
      el('div', { className: 'co-step__head' }, [el('span', { className: 'co-step__title', text: `Step ${n} · ${title}` }), aside]),
      ...children,
    ]);
    const countdown = ins.expiresAt ? Portal.badge('pending', '') : null;
    const paintCountdown = () => {
      if (!countdown) return;
      const ms = left();
      countdown.textContent = ms > 0 && o.status === 'pending' ? `${clock(ms)} left` : 'Window closed';
    };
    paintCountdown();
    const reads = el('span', { className: 't-meta', text: `1 check · Last just now · ${ORDER_STATUS_LABEL[o.status]}` });
    let count = 1;
    const reread = async (button) => {
      button?.setAttribute('aria-busy', 'true');
      await Portal.request(o, { delay: 600 });   // GET /cards/orders/{id}: reading never makes it advance
      button?.removeAttribute('aria-busy');
      count += 1;
      reads.textContent = `${count} checks · Last just now · ${ORDER_STATUS_LABEL[o.status]}`;
    };
    // Tick the countdown every second and re-read the order every 15 s while it is moving and this view is open.
    const tick = window.setInterval(() => {
      if (!countdown?.isConnected && !reads.isConnected) { window.clearInterval(tick); return; }
      paintCountdown();
      if (isMoving(o) && Math.round((Date.now() - opened) / 1000) % READ_EVERY_S === 0) reread();
    }, 1000);

    drawer.setTitle(o.kind === 'deposit' ? 'Pay for the top-up' : 'Pay for the new card');
    drawer.setSubtitle(`For ${holderOf(o).name}`);
    drawer.setBody([
      el('div', { className: 'co-paybar' }, [el('b', { text: `${o.amount} ${o.amountCurrency} ${o.kind === 'deposit' ? 'onto a card' : 'onto a new card'}` }), stateBadge(o)]),
      o.status === 'expired' ? banner(o) : null,
      o.status === 'detected' ? banner(o) : null,
      step(1, 'Send exactly this amount', countdown, [
        el('div', { className: 'co-pay__amount' }, [el('span', { className: 'co-pay__value u-num', text: ins.amount }), el('span', { className: 'co-pay__cur', text: ins.currency }), btn('Copy', { size: 'sm', iconName: 'copy', attrs: { 'data-copy': ins.amount } })]),
        el('p', { className: 't-meta', text: `Send this figure exactly, every decimal place included. It is the total rounded up to the ${o.payableDecimals} places ${o.network} carries. Less leaves the order unpaid; more has to be resolved by a person on our side.` }),
      ], 'accent'),
      step(2, 'Send it to this address', Portal.badge('draft', o.network), [
        el('p', { className: 't-meta', text: 'This address is yours alone, for this order alone. Never reuse it for another payment.' }),
        el('div', { className: 'co-pay__address' }, [el('span', { className: 'u-mono', text: ins.address }), btn('Copy', { size: 'sm', iconName: 'copy', attrs: { 'data-copy': ins.address } })]),
        ins.memo ? el('div', { className: 'field' }, [
          el('span', { className: 'field__label', text: 'Memo — send it with the payment or it cannot be matched' }),
          el('div', { className: 'co-pay__address' }, [el('span', { className: 'u-mono', text: ins.memo }), btn('Copy', { size: 'sm', iconName: 'copy', attrs: { 'data-copy': ins.memo } })]),
        ]) : null,
        el('div', { className: 'note note--danger' }, [iconEl('alert'), el('div', {}, [el('b', { text: 'Read before you send' }), el('ul', { className: 'co-list' }, [
          el('li', { text: 'Send the exact amount, every decimal place included.' }),
          el('li', { text: 'Exchange withdrawal fees come out of what you send. If we receive even slightly less, the order stays unpaid.' }),
          el('li', { text: `Send ${ins.currency} only, on ${NETWORKS[o.network]?.chain || o.network}.` }),
          ins.memo ? el('li', { text: 'Include the memo, or the payment cannot be matched.' }) : null,
          ins.expiresAt ? el('li', { text: 'Pay before the window closes.' }) : null,
        ])])]),
      ]),
      step(3, 'We watch for it', Portal.badge('awaiting', o.status === 'detected' ? 'Confirming' : 'Waiting'), [
        el('p', { className: 't-meta', text: `You can close this window. The order keeps its address and we keep watching. This view reads the order again every ${READ_EVERY_S} s while it is moving; Check now reads it once more. Nothing here needs clicking.` }),
        el('div', { className: 'co-step__row' }, [btn('Check now', { size: 'sm', iconName: 'rotate', onClick: (e) => reread(e.currentTarget) }), reads]),
        el('details', { className: 'co-tech' }, [el('summary', { text: 'Show technical details' }), kv([
          ['order', Portal.copyable(o.id)], ['requestId', Portal.copyable(o.requestId)], ['status', o.status.toUpperCase()],
          ['fulfilment', o.fulfilment ? o.fulfilment.toUpperCase() : 'null'], ['paymentSource', o.paymentSource.toUpperCase()],
          ['network', o.network], ['received', o.received || '0'], ['card', o.cardId || 'null'],
        ])]),
      ]),
      el('div', { className: 'co-box' }, [el('p', { className: 'co-box__title', text: 'Once paid' }), sums([[o.kind === 'deposit' ? 'Added to the card' : 'Opening balance on the card', `${o.amount} ${o.amountCurrency}`]]), el('p', { className: 't-meta', text: 'We then open or fund the card automatically. There is nothing for you to press.' })]),
    ]);
    drawer.setFooter([
      btn('Order details', { onClick: () => { window.clearInterval(tick); showOrder(o, drawer); } }),
      el('span', { className: 'toolbar__spacer' }),
      o.status === 'pending' || o.status === 'expired' ? btn('Cancel order', { variant: 'danger', onClick: () => cancelOrder(o, drawer) }) : null,
      btn('Close', { variant: 'primary', attrs: { 'data-dialog-close': '' } }),
    ].filter(Boolean), 'The order stays under Awaiting payment');
  }

  /* New order drawer --------------------------------------------------------------------- */
  /** Smallest and largest amount the product takes, and whether 0 is allowed (no opening deposit required). */
  function limitsFor(product, kind, issuer) {
    const l = product.depositLimits;
    const allowZero = kind === 'issuance' && !l.requiresInitialDeposit;
    let min = Number(kind === 'issuance' ? (l.minInitialDeposit ?? l.minPerTransaction ?? 0) : (l.minPerTransaction ?? 0));
    if (issuer.wholeCents) min = Math.max(min, INTERLACE_MIN);
    const max = Math.max(Number(l.maxPerTransaction ?? Infinity), Number(l.minInitialDeposit ?? 0));
    return { min, max, allowZero, cents: !!issuer.wholeCents };
  }
  function amountError(value, lim, currency) {
    if (!(lim.cents ? CENTS : AMOUNT).test(value)) return lim.cents && AMOUNT.test(value) ? CENTS_MESSAGE : 'Enter an amount, like 100 or 100.50 (up to 8 decimal places).';
    const n = Number(value);
    if (n === 0 && lim.allowZero) return '';
    if (n < lim.min) return `Enter at least ${lim.min} ${currency}${lim.allowZero ? ', or 0 to open the card empty' : ''}.`;
    if (n > lim.max) return `At most ${fmt.count(lim.max)} ${currency} in one go.`;
    return '';
  }

  function newOrder({ holderId = '', cardId = '' } = {}) {
    const topCard = cards.find((c) => c.id === cardId && c.status === 'active');
    const prefill = orderable().find((h) => h.id === (topCard?.cardholderId || holderId));
    const values = {
      kind: topCard ? 'deposit' : 'issuance', cardholderId: prefill?.id || '', cardId: topCard?.id || '', productId: '', amount: '', source: 'order_address', network: 'TRON', ownFee: '0',
      nameOnCard: '', remark: '',
    };
    const drawer = Portal.drawer.open({ title: 'New card order', subtitle: 'Only approved cardholders can receive a card' });
    detailsStep();

    function detailsStep() {
      const radio = (name, value, title, desc, checked) => el('label', { className: 'radio-card' }, [
        el('input', { attrs: { type: 'radio', name, value, checked } }),
        el('span', { className: 'radio-card__body' }, [el('span', { className: 'radio-card__title', text: title }), el('span', { className: 'radio-card__desc', text: desc })]),
        el('span', { className: 'radio-card__dot', attrs: { 'aria-hidden': 'true' } }),
      ]);
      const group = (label, node, help) => el('div', { className: 'field', attrs: { role: 'group' } }, [el('span', { className: 'field__label', text: label }), node, help ? el('p', { className: 'field__help', text: help }) : null]);
      const radios = (name, label, items) => el('div', { className: 'radio-cards radio-cards--2', attrs: { role: 'radiogroup', 'aria-label': label } }, items.map(([v, t, d]) => radio(name, v, t, d, v === values[name])));

      const kind = radios('kind', 'What to order', [['issuance', 'New card', 'Open a new card with an opening balance'], ['deposit', 'Top up a card', 'Add money to a card the person already has']]);
      const holder = el('select', { className: 'select select--block', attrs: { id: 'no-holder', 'data-search': '' } });
      const issuer = el('select', { className: 'select select--block', attrs: { id: 'no-issuer', disabled: true } }, issuers.map((i) => el('option', { text: i.name, attrs: { value: i.name, 'data-img': i.logo } })));
      const product = el('select', { className: 'select select--block', attrs: { id: 'no-product' } });
      const card = el('select', { className: 'select select--block', attrs: { id: 'no-card' } });
      const amount = el('input', { className: 'input u-num', attrs: { id: 'no-amount', inputmode: 'decimal', maxlength: '18', value: values.amount, placeholder: '100' } });
      const currencyAddon = el('span', { className: 'input-affix__addon', text: 'USD' });
      const useMin = el('button', { className: 'inline-link co-linkbtn', attrs: { type: 'button' } }, ['Use minimum']);
      const amountHelp = el('p', { className: 'field__help' });
      const nameOnCard = el('input', { className: 'input', attrs: { id: 'no-name', maxlength: '150', autocomplete: 'off', value: values.nameOnCard, placeholder: 'AVA HADDAD' } });
      const remark = el('input', { className: 'input', attrs: { id: 'no-remark', maxlength: '255', autocomplete: 'off', value: values.remark, placeholder: 'e.g. October top-up' } });
      const sourceItems = [['order_address', 'Send a crypto payment', 'You get an address for this order alone and pay it']];
      if (balance.enabled) sourceItems.push(['partner_balance', 'Pay from your balance', `Paid the moment you order. ${fmt.money(balance.total())} USDT across your balances.`]);
      const source = radios('source', 'How to pay', sourceItems);
      const network = el('div', { className: 'radio-cards radio-cards--2', attrs: { role: 'radiogroup', 'aria-label': 'Pay with' } });
      const ownFee = el('input', { className: 'input u-num', attrs: { id: 'no-fee', inputmode: 'decimal', maxlength: '12', value: values.ownFee, placeholder: '0' } });
      const pays = el('div', { className: 'co-quote', attrs: { 'aria-live': 'polite' } });

      const n = (i, title) => el('span', { className: 'co-num' }, [el('span', { className: 'co-num__dot', text: String(i) }), title]);
      const productField = field('no-product', '', product, "The card the issuer opens. Its own fee is part of the price below.");
      const cardField = field('no-card', '', card, 'Only active cards can be topped up.');
      productField.querySelector('label').append(n(1, 'Card product'));
      cardField.querySelector('label').append(n(1, 'Card to top up'));
      const amountField = el('div', { className: 'field' }, [
        el('div', { className: 'field__row' }, [el('label', { className: 'field__label', attrs: { for: 'no-amount' } }, [n(2, 'Amount')]), useMin]),
        el('div', { className: 'input-affix input-affix--suffix' }, [amount, currencyAddon]),
        amountHelp,
      ]);
      const nameField = field('no-name', 'Name on card', nameOnCard, 'Printed on the card. Axys needs one; it is prefilled from the profile.');
      const remarkField = field('no-remark', 'Remark for the provider (optional)', remark, 'Sent to the provider with the top-up, up to 255 characters. It cannot be changed after ordering.');
      const feeAddon = el('span', { className: 'input-affix__addon', text: 'USDT' });
      const feeField = field('no-fee', '', el('div', { className: 'input-affix input-affix--suffix' }, [ownFee, feeAddon]), 'What you charge your own customer. It is added to what is sent and carried untouched. Leave at 0 to charge nothing.');
      const openTopUp = el('div', { className: 'note note--warning', attrs: { hidden: true } });
      const cardBalanceNow = el('p', { className: 'field__help' });
      cardField.append(cardBalanceNow);
      const networkGroup = group('', network);
      const sourceGroup = group('', source, balance.enabled ? null : NO_BALANCE);
      sourceGroup.firstChild.append(n(3, 'How to pay'));
      networkGroup.firstChild.append(n(4, 'Pay with'));
      const networkHelp = el('p', { className: 'field__help' });
      networkGroup.append(networkHelp);

      const kindNow = () => kind.querySelector('input:checked').value;
      const sourceNow = () => source.querySelector('input:checked').value;
      const networkNow = () => network.querySelector('input:checked')?.value || 'TRON';
      const holderNow = () => cardholders.find((h) => h.id === holder.value);
      const issuerNow = () => issuerOf(holderNow()?.issuer || issuer.value);
      const cardNow = () => cards.find((c) => c.id === card.value);
      const productNow = () => (kindNow() === 'deposit'
        ? issuerNow()?.products.find((p) => p.id === cardNow()?.productId)
        : issuerNow()?.products.find((p) => p.id === product.value));

      function fillHolders() {
        holder.replaceChildren(el('option', { text: 'Select a cardholder', attrs: { value: '' } }), ...orderable().map((h) => el('option', { text: h.name, attrs: { value: h.id, selected: h.id === values.cardholderId, 'data-hint': h.email, 'data-img': issuerOf(h.issuer).logo } })));
      }
      function fillForHolder() {
        const h = holderNow();
        if (h) issuer.value = h.issuer;
        const list = h ? issuerOf(h.issuer).products : [];
        product.replaceChildren(...(list.length ? list.map((p) => el('option', { text: `${p.name} · ${fmt.humanize(p.type)}`, attrs: { value: p.id, selected: p.id === values.productId, 'data-hint': `${p.cardFee} USDT card fee` } })) : [el('option', { text: 'Select a cardholder first', attrs: { value: '' } })]));
        const owned = h ? cards.filter((c) => c.cardholderId === h.id && c.status === 'active') : [];
        card.replaceChildren(...(owned.length ? owned.map((c) => el('option', { text: `•••• ${c.last4}`, attrs: { value: c.id, selected: c.id === values.cardId, 'data-hint': `${c.product} · ${c.currency}` } })) : [el('option', { text: h ? 'No active cards' : 'Select a cardholder first', attrs: { value: '' } })]));
        if (h && !nameOnCard.value) nameOnCard.value = h.name.toUpperCase();
        const nets = issuerOf(h?.issuer || issuer.value).networks;
        const keep = nets.includes(networkNow()) ? networkNow() : nets[0];
        network.replaceChildren(...nets.map((k) => radio('network', k, NETWORKS[k].label, `${NETWORKS[k].desc}${balance.enabled ? ` Your balance: ${fmt.money(walletOf(k)?.balance || 0)} USDT.` : ''}`, k === keep)));
        networkHelp.textContent = issuerNow()?.wholeCents ? INTERLACE_NETWORK_REFUSAL : '';
        networkHelp.hidden = !networkHelp.textContent;
      }
      /** Own fee in USDT: typed in USDT for a new card, as a percent of the amount for a top-up. */
      const ownFeeUsdt = (amt) => {
        const v = FEE.test(ownFee.value.trim()) ? Number(ownFee.value) : 0;
        return kindNow() === 'deposit' ? Math.round(amt * v) / 100 : v;
      };
      function refresh() {
        const top = kindNow() === 'deposit';
        feeAddon.textContent = top ? '%' : 'USDT';
        const c = top ? cardNow() : null;
        cardBalanceNow.textContent = c?.balance ? `Card balance now: ${fmt.money(c.balance.available)} ${c.currency}` : '';
        const open = c && orders.find((o) => o.kind === 'deposit' && o.cardId === c.id && isMoving(o));
        openTopUp.hidden = !open;
        openTopUp.replaceChildren(...(open ? [iconEl('alert'), el('span', {}, [`A top-up is still open on this card (${chipOf(open)[1]}). Check it before ordering another. `, el('a', { className: 'inline-link', attrs: { href: `card-orders.html?order=${encodeURIComponent(open.id)}` } }, ['View it'])])] : []));
        productField.hidden = top;
        cardField.hidden = !top;
        const iss = issuerNow();
        const p = productNow();
        nameField.hidden = top || iss?.nameOnCard !== 'required';
        remarkField.hidden = !top;
        currencyAddon.textContent = p?.currency || 'USD';
        if (!p) { amountHelp.textContent = 'This is what lands on the card.'; useMin.hidden = true; pays.replaceChildren(el('p', { className: 't-meta', text: 'Choose a cardholder and a product to see the price.' })); return; }
        const lim = limitsFor(p, kindNow(), iss);
        useMin.hidden = false;
        amountHelp.textContent = lim.allowZero
          ? `This product needs no opening deposit — 0 is fine. Otherwise ${lim.min} to ${fmt.count(lim.max)} ${p.currency}${lim.cents ? ', in whole cents' : ''}.`
          : `This is what lands on the card. Minimum ${lim.min} ${p.currency}, at most ${fmt.count(lim.max)}; fees are on top${lim.cents ? '. Whole cents only' : ''}.`;
        const value = amount.value.trim();
        if (!value || amountError(value, lim, p.currency)) { pays.replaceChildren(el('p', { className: 't-meta', text: value ? amountError(value, lim, p.currency) : `Enter an amount to see the price.` })); return; }
        const q = quote({ kind: top ? 'deposit' : 'issuance', amount: Number(value), product: p, ownFee: ownFeeUsdt(Number(value)), network: networkNow() });
        pays.replaceChildren(el('p', { className: 'co-quote__title', text: 'What the customer pays' }), sums(quoteRows(q, top ? 'deposit' : 'issuance', p.currency, networkNow(), c?.balance?.available ?? null)), el('p', { className: 't-meta', text: 'Indicative. The order answers the exact figure.' }));
      }

      fillHolders();
      fillForHolder();
      holder.addEventListener('change', () => { values.productId = ''; values.cardId = ''; nameOnCard.value = ''; fillForHolder(); refresh(); });
      useMin.addEventListener('click', () => { const p = productNow(); if (!p) return; amount.value = String(limitsFor(p, kindNow(), issuerNow()).min); refresh(); amount.focus(); });
      [kind, source, network].forEach((g) => g.addEventListener('change', refresh));
      [product, card].forEach((s) => s.addEventListener('change', refresh));
      [amount, ownFee].forEach((i) => i.addEventListener('input', refresh));
      refresh();

      drawer.setTitle('New card order');
      drawer.setSubtitle('Only approved cardholders can receive a card');
      drawer.setBody([
        group('What to order', kind),
        el('div', { className: 'form-grid form-grid--2' }, [
          el('div', { className: 'span-2' }, [field('no-holder', 'Cardholder', holder, 'Only cardholders approved by their issuer are listed. Search by name or email.')]),
          el('div', { className: 'span-2' }, [field('no-issuer', 'Issuer', issuer, 'Set from the cardholder.')]),
        ]),
        el('div', { className: 'co-steps' }, [productField, cardField]),
        openTopUp,
        amountField,
        nameField,
        sourceGroup,
        networkGroup,
        remarkField,
        feeField,
        pays,
      ]);
      feeField.querySelector('label').append(n(5, 'Your own fee'));

      drawer.setFooter([
        btn('Cancel', { attrs: { 'data-dialog-close': '' } }),
        btn('Review order', { variant: 'primary', onClick: () => {
          const top = kindNow() === 'deposit';
          const p = productNow();
          const iss = issuerNow();
          const amt = amount.value.trim();
          const net = networkNow();
          const fromBalance = sourceNow() === 'partner_balance';
          const lim = p ? limitsFor(p, kindNow(), iss) : null;
          const q = p && lim && !amountError(amt, lim, p.currency) ? quote({ kind: top ? 'deposit' : 'issuance', amount: Number(amt), product: p, ownFee: ownFeeUsdt(Number(amt)), network: net }) : null;
          const needsName = !top && iss?.nameOnCard === 'required';
          const checks = [
            [holder, Portal.fieldError(holder, holderNow() ? '' : 'Select an approved cardholder.')],
            top ? [card, Portal.fieldError(card, cardNow() ? '' : 'This cardholder has no active card to top up.')] : [product, Portal.fieldError(product, productNow() ? '' : 'Select a card product.')],
            [amount, Portal.fieldError(amount, !p ? '' : amountError(amt, lim, p.currency))],
            needsName ? [nameOnCard, Portal.fieldError(nameOnCard, nameOnCard.value.trim() ? '' : 'Enter the name to print on the card.')] : null,
            [ownFee, Portal.fieldError(ownFee, FEE.test(ownFee.value.trim()) && (!top || Number(ownFee.value) <= 100) ? '' : top ? 'Enter a percent from 0 to 100.' : 'Enter 0 or a positive amount, up to 6 decimal places.')],
            [amount, !fromBalance || !q || Number(q.payable) <= (walletOf(net)?.balance || 0) ? true : Portal.fieldError(amount, `Your ${NETWORKS[net].label} balance (${fmt.money(walletOf(net)?.balance || 0)} USDT) does not cover ${usdt(q.payable)}. Pick the other network or pay at the order's own address.`)],
          ].filter(Boolean);
          const invalid = checks.find(([, ok]) => !ok);
          if (invalid) { invalid[0].focus(); return; }
          Object.assign(values, {
            kind: top ? 'deposit' : 'issuance', cardholderId: holder.value, cardId: top ? card.value : '', productId: p.id,
            amount: String(Number(amt)), source: sourceNow(), network: net, ownFee: String(ownFeeUsdt(Number(amt))),
            nameOnCard: needsName ? nameOnCard.value.trim().slice(0, 150) : '', remark: top ? remark.value.trim().slice(0, 255) : '',
          });
          reviewStep();
        } }),
      ]);
      (prefill ? amount : holder).focus();
    }

    const productOf = () => issuerOf(cardholders.find((x) => x.id === values.cardholderId).issuer).products.find((p) => p.id === values.productId);

    function reviewStep() {
      const h = cardholders.find((x) => x.id === values.cardholderId);
      const p = productOf();
      const q = quote({ kind: values.kind, amount: Number(values.amount), product: p, ownFee: Number(values.ownFee), network: values.network });
      const crypto = values.source === 'order_address';
      drawer.setTitle('Review order');
      drawer.setSubtitle(`For ${h.name}`);
      drawer.setBody([
        el('p', { className: 't-meta', text: crypto ? `After you confirm you get a ${values.network} address for this order alone, and the exact amount to send. ${h.issuer} opens the card once the money arrives.` : `${usdt(q.payable)} is taken from your ${values.network} balance now. The platform then carries the order out by itself.` }),
        kv([
          ['Cardholder', `${h.name} · ${h.email}`],
          ['Issuer', issuerLabel(h.issuer)],
          values.kind === 'deposit' ? ['Card', `•••• ${cards.find((c) => c.id === values.cardId).last4} · ${p.name}`] : ['Card product', `${p.name} · ${fmt.humanize(p.type)}`],
          [values.kind === 'deposit' ? 'Added to the card' : 'Opening balance', `${values.amount} ${p.currency}`],
          values.nameOnCard ? ['Name on card', values.nameOnCard] : null,
          values.remark ? ['Remark for the provider', values.remark] : null,
          ['Paid with', crypto ? `${NETWORKS[values.network].label} at the order's own address` : `Your balance · ${NETWORKS[values.network].label}`],
        ]),
        section('What the customer pays', [sums(quoteRows(q, values.kind, p.currency, values.network, values.kind === 'deposit' ? cards.find((c) => c.id === values.cardId).balance?.available ?? null : null)), el('p', { className: 't-meta', text: 'Indicative. The order answers the exact figure.' })]),
      ]);
      drawer.setFooter([
        btn('Back', { onClick: detailsStep }),
        btn(crypto ? 'Continue to payment' : `Pay ${usdt(q.payable)} from balance`, { variant: 'primary', onClick: () => create(p, q) }),
      ]);
    }

    /** POST /cards/orders/issuance or /cards/orders/deposit with a fresh requestId. */
    async function create(p, q) {
      drawer.el.querySelector('.drawer__foot .btn--primary').setAttribute('aria-busy', 'true');
      const h = cardholders.find((x) => x.id === values.cardholderId);
      const iss = issuerOf(h.issuer);
      const crypto = values.source === 'order_address';
      const now = nowIso();
      const order = {
        id: uuid(), requestId: `ord-${Date.now()}-${randomHex(3)}`, kind: values.kind,
        status: crypto ? 'pending' : 'paid', fulfilment: null, fulfilmentReason: null,
        paymentSource: values.source, network: values.network, cardholderId: h.id, issuer: h.issuer, providerKey: iss.providerKey,
        productId: p.id, product: p.name, type: p.type, amount: values.amount, amountCurrency: p.currency,
        nameOnCard: values.nameOnCard || null, remark: values.remark || null, ...q,
        currency: 'USDT', received: null,
        instruction: crypto ? { network: values.network, address: values.network === 'TRON' ? `TUL${randomHex(15)}x` : `0x${randomHex(20)}`, memo: null, amount: q.payable, currency: 'USDT', expiresAt: new Date(NOW + 60 * 60000).toISOString() } : null,
        created: now, updated: now, paidAt: crypto ? null : now,
        cardId: values.kind === 'deposit' ? values.cardId : null,
        events: [{ title: values.kind === 'deposit' ? 'Top-up ordered' : 'Card ordered', desc: `card_order.status_updated · ${crypto ? `PENDING · awaiting ${q.payable} USDT on ${values.network}` : 'PAID from your balance'} · by pocket@pocket.com`, time: now, tone: '' }],
      };
      if (!crypto) {
        order.events.push({ title: 'Payment confirmed', desc: 'Taken from your partner balance', time: now, tone: 'success' });
        const wallet = walletOf(values.network);
        wallet.balance = Math.round((wallet.balance - Number(q.payable)) * 1e8) / 1e8;
        wallet.lastMovementAt = now;
        balance.movements.unshift({ id: uuid(), time: now, type: 'ORDER_PAYMENT', direction: 'DEBIT', network: values.network, currency: 'USDT', amount: Number(q.payable), after: wallet.balance, orderId: order.id, txId: null });
      }
      await Portal.request(order, { delay: 600 });
      orders.unshift(order);
      refreshAll();
      Portal.toast(crypto ? 'Order created. Send the payment to finish.' : 'Order paid from your balance');
      if (crypto) payStep(order, drawer);
      else showOrder(order, drawer);
    }
  }

  $('[data-new-order]')?.addEventListener('click', () => newOrder());

  /* Search palette entries + deep links ----------------------------------------------------- */
  Portal.searchIndex = scoped(orders).slice(0, 40).map((o) => ({ label: `${kindLabel(o)} · ${holderOf(o).name}`, hint: `${o.amount} ${o.amountCurrency} · ${o.issuer} · ${chipOf(o)[1]}`, run: () => openOrder(o) }));
  const deepOrder = orders.find((o) => o.id === params.get('order'));
  if (params.get('new') === '1') window.setTimeout(() => newOrder({ holderId: params.get('cardholder'), cardId: params.get('card') }), 400);
  else if (deepOrder) window.setTimeout(() => openOrder(deepOrder), 400);
})();
