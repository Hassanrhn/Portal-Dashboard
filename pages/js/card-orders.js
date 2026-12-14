/*
 * Card orders: every new card and top-up the partner ordered, paid or not (GET /cards/orders).
 * KPIs, state tabs (Needs attention · Awaiting payment · In progress · Completed · All), issuer filter
 * and a table with what lands on the card, what it costs and how it was paid.
 * Order drawer: payment banner, cardholder + card boxes, the money, the cost breakdown, remark,
 * timeline and IDs. New order drawer: cardholder → product (or card to top up) → opening balance →
 * how to pay → network → your own fee, with a live "what the customer pays"; crypto orders then
 * show the Pay step (exact amount, one-time address, payment window).
 * Deep links: ?state=needs_attention&issuer=Axys&q=…, ?order=<publicId>, ?new=1&cardholder=<id>
 * (from the Cardholders drawer) and ?new=1&card=<id> (top up that card).
 */
(function () {
  'use strict';

  const Portal = window.Portal;
  const { el, btn, iconEl, fmt } = Portal;
  const { NOW, issuerMark, quote, stateOf, issuers, cardholders, cards, orders, balance } = Portal.data.cards;
  const { countries } = Portal;
  const $ = (s, scope = document) => scope.querySelector(s);

  const STATES = ['needs_attention', 'awaiting_payment', 'in_progress', 'completed', 'all'];
  const STATE_LABEL = { needs_attention: 'Needs attention', awaiting_payment: 'Awaiting payment', in_progress: 'In progress', completed: 'Completed', cancelled: 'Cancelled' };
  const AMOUNT = /^\d{1,6}(\.\d{1,2})?$/;
  const AMOUNT_MIN = 10;
  const AMOUNT_MAX = 100000;
  const FEE = /^\d{1,5}(\.\d{1,6})?$/;
  const POSTAL = /^[A-Za-z0-9 -]{3,10}$/;
  const WINDOW_MIN = 60;          // payment window for crypto orders, minutes
  const NETWORKS = { TRON: { label: 'USDT on TRC-20', desc: 'TRON: lowest fees, usually confirms in about a minute.' }, BSC: { label: 'USDT on BSC', desc: 'BNB Smart Chain: low fees, fast confirmation.' } };

  const filters = { q: '', state: 'needs_attention', issuer: '', kind: '' };
  const params = new URLSearchParams(window.location.search);
  if (STATES.includes(params.get('state'))) filters.state = params.get('state');
  if (issuers.some((i) => i.name === params.get('issuer'))) filters.issuer = params.get('issuer');
  if (params.get('q')) filters.q = params.get('q').slice(0, 80);
  // Land on "All" when nothing needs attention, so the page never opens on an empty table.
  if (!params.get('state') && !orders.some((o) => stateOf(o) === 'needs_attention')) filters.state = 'all';

  const holderOf = (order) => cardholders.find((h) => h.id === order.cardholderId);
  const cardOf = (order) => cards.find((c) => c.id === order.cardId);
  const issuerOf = (name) => issuers.find((i) => i.name === name);
  const countryName = (code) => countries.find((c) => c.code === code)?.name || code;
  const issuerLabel = (issuer, text = issuer) => issuerMark(issuer, { text });
  const usdt = (v) => `${v} USDT`;
  const masked = (card) => (card ? `${card.bin}******${card.last4}` : 'Not opened yet');
  /** Short state badge: why an order needs attention (In review, Failed, Returned), otherwise its state. */
  function stateBadge(o) {
    if (o.status === 'in_review') return Portal.badge('in_review', 'In review');
    if (o.fulfilment === 'failed' || o.fulfilment === 'returned') return Portal.badge(o.fulfilment);
    if (stateOf(o) === 'completed') return Portal.badge('delivered', 'Delivered');
    if (stateOf(o) === 'awaiting_payment') return Portal.badge('awaiting_payment', 'Unpaid');
    return Portal.badge(stateOf(o), STATE_LABEL[stateOf(o)]);
  }
  const kindLabel = (o) => (o.kind === 'top_up' ? 'Top-up' : 'New card');
  function withFlag(code, text) {
    const flag = Portal.flag(code);
    flag.setAttribute('aria-hidden', 'true');
    return el('span', { className: 'with-flag' }, [flag, text]);
  }
  const nowIso = () => new Date(NOW).toISOString();
  const randomHex = (bytes) => Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, '0')).join('');
  const uuid = () => { const h = randomHex(16); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`; };
  const walletOf = (network) => balance.wallets.find((w) => w.network === network);
  const orderable = () => cardholders.filter((h) => h.kyc === 'verified' && h.status !== 'suspended' && issuerOf(h.issuer).status === 'connected');

  /* KPIs ------------------------------------------------------------------------------ */
  function renderKpis() {
    const count = (state) => orders.filter((o) => stateOf(o) === state).length;
    const delivered = orders.filter((o) => o.fulfilment === 'delivered');
    const live = cards.filter((c) => c.status === 'active').length;
    const awaiting = orders.filter((o) => stateOf(o) === 'awaiting_payment');
    const set = (key, value, meta) => { $(`[data-kpi="${key}"]`).textContent = value; $(`[data-kpi-meta="${key}"]`).textContent = meta; };
    set('live', fmt.count(live), `${cards.length - live} frozen`);
    set('loaded', `${fmt.count(delivered.reduce((sum, o) => sum + Number(o.amount), 0))} USD`, `${delivered.length} orders delivered`);
    set('progress', fmt.count(count('in_progress')), `${orders.filter((o) => stateOf(o) === 'in_progress').reduce((s, o) => s + Number(o.amount), 0)} USD on its way`);
    set('awaiting', fmt.count(awaiting.length), `${fmt.money(awaiting.reduce((s, o) => s + Number(o.owed), 0))} USDT to collect`);
    set('attention', fmt.count(count('needs_attention')), count('needs_attention') ? `${orders.filter((o) => o.status === 'in_review').length} in review` : 'All clear');
    $('[data-kpi-card="attention"]').classList.toggle('kpi--alert', count('needs_attention') > 0);
  }
  Portal.lazy.register('card-order-kpis', { fetch: () => Portal.request(orders), render: renderKpis });

  /* Table ----------------------------------------------------------------------------- */
  function actionFor(o) {
    const state = stateOf(o);
    if (state === 'needs_attention') return btn(o.fulfilment === 'failed' ? 'Retry' : 'Resolve', { size: 'sm', variant: 'danger', onClick: (e) => { e.stopPropagation(); openOrder(o); } });
    if (state === 'awaiting_payment') return btn('Pay', { size: 'sm', onClick: (e) => { e.stopPropagation(); payStep(o); } });
    return el('span', { className: 'u-muted', text: '—' });
  }

  const table = Portal.dataTable($('[data-table]'), {
    pageSize: 12,
    onRowClick: openOrder,
    rowLabel: (o) => `${kindLabel(o)} order for ${holderOf(o).name}`,
    empty: emptyState(),
    columns: [
      { label: 'State', filter: { type: 'options', value: (o) => stateOf(o), label: (v) => STATE_LABEL[v] }, render: (o) => el('span', { className: 'co-state' }, [stateBadge(o), el('span', { className: 'cell-sub', text: kindLabel(o) })]) },
      { label: 'Cardholder', filter: { type: 'text', value: (o) => `${holderOf(o).name} ${holderOf(o).email}`, placeholder: 'Name or email' }, render: (o) => holderOf(o).name },
      { label: 'Issuer', filter: { type: 'options', value: (o) => o.issuer }, render: (o) => issuerLabel(o.issuer) },
      { label: 'Card / product', filter: { type: 'text', value: (o) => `${o.product} ${cardOf(o)?.last4 || ''}` }, render: (o) => el('span', {}, [el('span', { className: cardOf(o) ? 'u-mono' : 'u-muted', text: cardOf(o) ? `•••• ${cardOf(o).last4}` : 'Not opened yet' }), el('span', { className: 'cell-sub', text: o.product })]) },
      { label: 'Onto the card', num: true, filter: { type: 'number', value: (o) => Number(o.amount) }, render: (o) => el('span', { className: 'u-num', text: `${o.amount} ${o.amountCurrency}` }) },
      { label: 'Cost', num: true, filter: { type: 'number', value: (o) => Number(o.owed) }, render: (o) => el('span', {}, [el('span', { className: 'u-num', text: `${o.owed} USDT` }), el('span', { className: 'cell-sub', text: o.paymentSource === 'partner_balance' ? 'From balance' : `Address · ${o.network}` })]) },
      { label: 'Ordered', num: true, filter: { type: 'date', value: (o) => o.created }, render: (o) => el('span', { className: 'u-muted', text: new Date(o.created).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }), attrs: { title: fmt.dateTime(o.created) } }) },
      { label: 'Action', render: actionFor },
    ],
  });

  function emptyState() {
    if (filters.state === 'needs_attention') return { icon: 'check-circle', title: 'Nothing needs your attention', text: 'Held-up and returned orders show up here.' };
    if (filters.state === 'awaiting_payment') return { icon: 'wallet', title: 'Nothing to pay', text: 'Crypto orders wait here until the money arrives.' };
    if (filters.state === 'all' && !filters.q && !filters.issuer && !filters.kind) return { icon: 'cards', title: 'No orders yet', text: "Order a card from a cardholder's profile, or top one up from its card." };
    return { icon: 'search', title: 'No card orders match these filters', text: 'Try another tab or issuer, or clear the filters.', action: btn('Clear filters', { onClick: clearFilters }) };
  }

  function matches(o, { ignoreState = false } = {}) {
    const q = filters.q.trim().toLowerCase();
    const h = holderOf(o);
    return (!q || [o.id, o.requestId, h.name, h.email, o.tracking || '', cardOf(o)?.last4 || ''].some((v) => v.toLowerCase().includes(q)))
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
    $('[data-clear]').hidden = !(filters.q || filters.issuer || filters.kind);
  }

  function syncControls() {
    $('[data-filter="q"]').value = filters.q;
    $('[data-filter="issuer"]').value = filters.issuer;
    $('[data-filter="kind"]').value = filters.kind;
    $('[data-filter="state"]').portalSelect?.(filters.state);
  }

  function clearFilters() {
    Object.assign(filters, { q: '', issuer: '', kind: '' });
    syncControls();
    apply();
  }

  let searchTimer;
  $('[data-filter="q"]').addEventListener('input', (event) => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => { filters.q = event.target.value; apply(); }, 150);
  });
  ['issuer', 'kind'].forEach((key) => $(`[data-filter="${key}"]`).addEventListener('change', (event) => { filters[key] = event.target.value; apply(); }));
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

  $('[data-export]').addEventListener('click', () => {
    Portal.downloadCsv('card-orders.csv', [
      { label: 'public_id', value: (o) => o.id }, { label: 'request_id', value: (o) => o.requestId },
      { label: 'type', value: (o) => o.kind.toUpperCase() }, { label: 'status', value: (o) => o.status.toUpperCase() },
      { label: 'fulfilment', value: (o) => o.fulfilment.toUpperCase() }, { label: 'payment_source', value: (o) => o.paymentSource.toUpperCase() },
      { label: 'provider', value: (o) => o.issuer.toUpperCase() }, { label: 'network', value: (o) => o.network },
      { label: 'cardholder_id', value: (o) => o.cardholderId }, { label: 'card_id', value: (o) => o.cardId || '' },
      { label: 'requested_amount', value: (o) => o.amount }, { label: 'requested_currency', value: (o) => o.amountCurrency },
      { label: 'provider_share', value: (o) => o.providerShare }, { label: 'service_issuance_fee', value: (o) => o.serviceIssuanceFee },
      { label: 'service_deposit_fee', value: (o) => o.serviceDepositFee }, { label: 'partner_own_fee', value: (o) => o.partnerOwnFee },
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
  function banner(o) {
    if (o.status === 'in_review') {
      return el('div', { className: 'note note--warning co-banner' }, [iconEl('alert'), el('div', {}, [
        el('b', { text: 'Our team is checking this order' }),
        el('p', { text: 'Something arrived but it did not settle the order by itself, usually a different amount than the one asked for, or two separate payments. Do not pay again. Someone on our side resolves it, and the order moves on its own once they do.' }),
        sums([['Asked for', usdt(o.owed)], ['Received', usdt(o.received)]]),
      ])]);
    }
    if (o.fulfilment === 'failed' || o.fulfilment === 'returned') return el('div', { className: 'note note--danger co-banner' }, [iconEl('x-circle'), el('div', {}, [el('b', { text: o.fulfilment === 'failed' ? 'The issuer refused this order' : 'Money returned to your balance' }), el('p', { text: o.failure })])]);
    if (o.status === 'awaiting_payment') return el('div', { className: 'note note--warning co-banner' }, [iconEl('clock'), el('div', {}, [el('b', { text: 'Waiting for the payment' }), el('p', { text: `Send exactly ${usdt(o.owed)} on ${o.network} to the order's own address. The order starts by itself once it arrives.` })])]);
    if (o.status === 'cancelled') return el('div', { className: 'note co-banner' }, [iconEl('info'), el('span', { text: 'This order was cancelled. Nothing was charged.' })]);
    return el('div', { className: 'note note--success co-banner co-banner--center' }, [iconEl('check-circle'), el('div', {}, [
      el('b', { text: 'Payment confirmed' }),
      el('p', { text: o.paymentSource === 'partner_balance' ? 'Paid from your partner balance. Nothing further is owed.' : `Paid in full on ${o.network}. Nothing further is owed.` }),
    ])]);
  }

  function personBoxes(o) {
    const h = holderOf(o);
    const card = cardOf(o);
    const box = (title, main, sub, link) => el('div', { className: 'co-box' }, [el('p', { className: 'co-box__title', text: title }), el('p', { className: 'co-box__main', text: main }), sub ? el('p', { className: 'co-box__sub', text: sub }) : null, link]);
    return el('div', { className: 'co-boxes' }, [
      box('Cardholder', h.name, h.email, el('a', { className: 'inline-link', attrs: { href: `cardholders.html?cardholder=${encodeURIComponent(h.id)}` } }, ['Open profile', iconEl('arrow-right')])),
      box(o.kind === 'top_up' ? 'Card topped up' : 'Card / product', masked(card), `${o.product} · ${fmt.humanize(o.type)} · ${o.amountCurrency}`,
        card ? el('a', { className: 'inline-link', attrs: { href: `cardholders.html?cardholder=${encodeURIComponent(h.id)}` } }, ['Open card', iconEl('arrow-right')]) : null),
    ]);
  }

  function detailBody(o) {
    const balance = o.paymentSource === 'partner_balance';
    return [
      el('div', { className: 'co-tags' }, [Portal.badge(o.kind === 'top_up' ? 'open' : 'draft', kindLabel(o)), stateBadge(o), Portal.badge('draft', balance ? 'From balance' : `Crypto · ${o.network}`)]),
      el('div', { className: 'amount-hero' }, [
        el('span', { className: 'amount-hero__value', text: `${o.amount} ${o.amountCurrency}` }),
        el('span', { className: 'amount-hero__currency', text: o.kind === 'top_up' ? 'onto a card' : 'on a new card' }),
      ]),
      banner(o),
      personBoxes(o),
      section('The money', [sums([
        [o.kind === 'top_up' ? 'Added to the card' : 'Opening balance', `${o.amount} ${o.amountCurrency}`],
        [balance ? 'Taken from your balance' : 'Asked of the customer', usdt(o.owed)],
        balance ? null : ['Received', o.received ? usdt(o.received) : 'Nothing yet'],
        ['Paid on', balance ? `Partner balance · ${o.network}` : o.network],
      ])]),
      section('Cost breakdown', [sums([
        ['Funding the card', usdt(o.funding)],
        ['Includes exchange fee', usdt(o.exchangeFee), { sub: true }],
        o.kind === 'issuance' ? ['Card issuance fee', usdt(o.cardFee)] : null,
        o.kind === 'issuance' ? ['Service fee · issuance', usdt(o.serviceIssuanceFee)] : null,
        ['Service fee · deposit (10.23%)', usdt(o.serviceDepositFee)],
        ['Your own fee', usdt(o.partnerOwnFee)],
        ['Total', usdt(o.owed), { total: true }],
      ])]),
      o.remark ? section('Remark sent to the issuer', [el('p', { className: 'u-mono co-remark', text: o.remark })]) : null,
      section('Timeline', [timeline(o.events)], el('a', { className: 'btn btn--ghost btn--sm', attrs: { href: 'webhooks.html' } }, ['Webhooks', iconEl('arrow-right')])),
      section('Details', [kv([
        ['Order ID', Portal.copyable(o.id)],
        ['Request ID', Portal.copyable(o.requestId)],
        ['Issuer', issuerLabel(o.issuer, `${o.issuer} · ${issuerOf(o.issuer).program}`)],
        o.address ? ['Payment address', Portal.copyable(o.address)] : null,
        o.paidAt ? ['Paid', fmt.dateTime(o.paidAt)] : null,
        ['Ordered', fmt.dateTime(o.created)],
        ['Last change', fmt.dateTime(o.updated)],
      ])]),
      o.shipping ? section('Shipping', [kv([
        ['Address', `${o.shipping.line1}, ${o.shipping.city} ${o.shipping.postal}`],
        ['Country', withFlag(o.shipping.country, countryName(o.shipping.country))],
        ['Tracking number', o.tracking ? Portal.copyable(o.tracking) : el('span', { className: 'u-muted', text: 'Assigned when the card ships' })],
      ])]) : null,
    ];
  }

  function actionsFor(o, drawer) {
    const actions = [];
    if (o.fulfilment === 'failed') actions.push(btn('Retry order', { variant: 'primary', iconName: 'rotate', onClick: () => retryOrder(o, drawer) }));
    if (o.status === 'in_review') actions.push(el('a', { className: 'btn', attrs: { href: 'support.html' } }, [iconEl('support'), 'Contact support']));
    if (o.status === 'awaiting_payment') {
      actions.push(btn('Cancel order', { variant: 'danger', onClick: () => cancelOrder(o, drawer) }));
      actions.push(btn('Show payment details', { variant: 'primary', onClick: () => payStep(o, drawer) }));
    }
    return [btn('Close', { attrs: { 'data-dialog-close': '' } }), el('span', { className: 'toolbar__spacer' }), ...actions];
  }

  function showOrder(o, drawer) {
    drawer.setTitle(`${o.amount} ${o.amountCurrency} ${o.kind === 'top_up' ? 'onto a card' : 'on a new card'}`);
    drawer.setSubtitle(`${holderOf(o).name} · ${fmt.dateTime(o.created)}`);
    drawer.setBody(detailBody(o));
    drawer.setFooter(actionsFor(o, drawer));
  }

  function openOrder(o) {
    const drawer = Portal.drawer.open({ title: '', subtitle: `${holderOf(o).name} · ${fmt.dateTime(o.created)}`, leading: issuerMark(o.issuer, { size: 'lg' }) });
    showOrder(o, drawer);
  }

  const touch = (o, event) => { o.events.push(event); o.updated = event.time; };

  async function retryOrder(o, drawer) {
    drawer.el.querySelector('.drawer__foot .btn--primary').setAttribute('aria-busy', 'true');
    await Portal.request(null, { delay: 700 });
    o.fulfilment = 'processing';
    o.failure = null;
    touch(o, { title: 'Order retried', desc: 'card_order.status_updated · processing · sent again by pocket@pocket.com', time: nowIso(), tone: 'warning' });
    showOrder(o, drawer);
    renderKpis();
    apply();
    Portal.toast('Order sent to the issuer again');
  }

  async function cancelOrder(o, drawer) {
    const ok = await Portal.confirm({
      title: 'Cancel this order?', tone: 'danger', confirmLabel: 'Cancel order', cancelLabel: 'Keep order',
      message: 'The payment address stops watching. Do not send money to it after this.',
      details: [['Order ID', o.id], ['Cardholder', holderOf(o).name], ['Amount', `${o.amount} ${o.amountCurrency}`]],
    });
    if (!ok) return;
    o.status = 'cancelled';
    touch(o, { title: 'Order cancelled', desc: 'card_order.status_updated · cancelled from Portal by pocket@pocket.com', time: nowIso(), tone: '' });
    showOrder(o, drawer);
    renderKpis();
    apply();
    Portal.toast('Order cancelled');
  }

  /* Pay step: exact amount, one-time address, payment window ----------------------------- */
  function payStep(o, existing) {
    const drawer = existing || Portal.drawer.open({ title: 'Pay for the order', subtitle: holderOf(o).name });
    const closesAt = new Date(o.created).getTime() + WINDOW_MIN * 60000;
    const left = Math.max(0, Math.round((closesAt - NOW) / 60000));
    const step = (n, title, aside, children, tone = '') => el('section', { className: `co-step${tone ? ` co-step--${tone}` : ''}` }, [
      el('div', { className: 'co-step__head' }, [el('span', { className: 'co-step__title', text: `Step ${n} · ${title}` }), aside]),
      ...children,
    ]);
    const checks = el('span', { className: 't-meta', text: '1 check · last just now' });
    let count = 1;
    drawer.setTitle(o.kind === 'top_up' ? 'Pay for the top-up' : 'Pay for the new card');
    drawer.setSubtitle(`For ${holderOf(o).name}`);
    drawer.setBody([
      el('div', { className: 'co-paybar' }, [el('b', { text: `${o.amount} ${o.amountCurrency} ${o.kind === 'top_up' ? 'onto a card' : 'onto a new card'}` }), Portal.badge('draft', o.network)]),
      step(1, 'Send exactly this amount', Portal.badge('pending', left ? `${left} min left` : 'Window closed'), [
        el('div', { className: 'co-pay__amount' }, [el('span', { className: 'co-pay__value u-num', text: o.owed }), el('span', { className: 'co-pay__cur', text: 'USDT' }), btn('Copy', { size: 'sm', iconName: 'copy', attrs: { 'data-copy': o.owed } })]),
        el('p', { className: 't-meta', text: 'Every decimal place included. Less leaves the order unpaid; more has to be resolved by a person on our side.' }),
      ], 'accent'),
      step(2, 'Send it to this address', Portal.badge('draft', o.network), [
        el('p', { className: 't-meta', text: 'This address is for this order alone. Never reuse it for another payment.' }),
        el('div', { className: 'co-pay__address' }, [el('span', { className: 'u-mono', text: o.address }), btn('Copy', { size: 'sm', iconName: 'copy', attrs: { 'data-copy': o.address } })]),
        el('div', { className: 'note note--danger' }, [iconEl('alert'), el('div', {}, [el('b', { text: 'Read before you send' }), el('ul', { className: 'co-list' }, [
          el('li', { text: 'Send the exact amount, every decimal place included.' }),
          el('li', { text: 'Exchange withdrawal fees come out of what you send. If we receive even slightly less, the order stays unpaid.' }),
          el('li', { text: `Send USDT only, on ${o.network === 'TRON' ? 'TRON (TRC-20)' : 'BNB Smart Chain (BEP-20)'}.` }),
          el('li', { text: 'Pay before the window closes.' }),
        ])])]),
      ]),
      step(3, 'We watch for it', Portal.badge('awaiting', 'Waiting'), [
        el('p', { className: 't-meta', text: 'You can close this window. The order keeps its address and we keep watching. Nothing here needs clicking.' }),
        el('div', { className: 'co-step__row' }, [btn('Check now', { size: 'sm', iconName: 'rotate', onClick: async (e) => {
          e.currentTarget.setAttribute('aria-busy', 'true');
          await Portal.request(null, { delay: 600 });
          e.currentTarget.removeAttribute('aria-busy');
          count += 1;
          checks.textContent = `${count} checks · last just now · nothing yet`;
        } }), checks]),
      ]),
      el('div', { className: 'co-box' }, [el('p', { className: 'co-box__title', text: 'Once paid' }), sums([[o.kind === 'top_up' ? 'Added to the card' : 'Opening balance on the card', `${o.amount} ${o.amountCurrency}`]]), el('p', { className: 't-meta', text: 'We then open or fund the card automatically. There is nothing for you to press.' })]),
    ]);
    drawer.setFooter([btn('Order details', { onClick: () => showOrder(o, drawer) }), el('span', { className: 'toolbar__spacer' }), btn('Close', { variant: 'primary', attrs: { 'data-dialog-close': '' } })], 'The order stays under Awaiting payment');
  }

  /* New order drawer --------------------------------------------------------------------- */
  function newOrder({ holderId = '', cardId = '' } = {}) {
    const topCard = cards.find((c) => c.id === cardId);
    const prefill = orderable().find((h) => h.id === (topCard?.cardholderId || holderId));
    const values = {
      kind: topCard ? 'top_up' : 'issuance', cardholderId: prefill?.id || '', cardId: topCard?.id || '', productId: '', amount: '10', source: 'crypto', network: 'TRON', ownFee: '0',
      line1: '', city: '', postal: '', country: prefill?.country || '',
    };
    const drawer = Portal.drawer.open({ title: 'New card order', subtitle: 'Only cardholders with verified KYC can receive a card' });
    detailsStep();

    function detailsStep() {
      const radio = (name, value, title, desc, checked) => el('label', { className: 'radio-card' }, [
        el('input', { attrs: { type: 'radio', name, value, checked } }),
        el('span', { className: 'radio-card__body' }, [el('span', { className: 'radio-card__title', text: title }), el('span', { className: 'radio-card__desc', text: desc })]),
        el('span', { className: 'radio-card__dot', attrs: { 'aria-hidden': 'true' } }),
      ]);
      const group = (label, node) => el('div', { className: 'field', attrs: { role: 'group' } }, [el('span', { className: 'field__label', text: label }), node]);
      const radios = (name, label, items) => el('div', { className: 'radio-cards radio-cards--2', attrs: { role: 'radiogroup', 'aria-label': label } }, items.map(([v, t, d]) => radio(name, v, t, d, v === values[name])));

      const kind = radios('kind', 'What to order', [['issuance', 'New card', 'Open a new card with an opening balance'], ['top_up', 'Top up a card', 'Add money to a card the person already has']]);
      const holder = el('select', { className: 'select select--block', attrs: { id: 'no-holder', 'data-search': '' } });
      const issuer = el('select', { className: 'select select--block', attrs: { id: 'no-issuer', disabled: true } }, issuers.map((i) => el('option', { text: `${i.name} · ${i.program}`, attrs: { value: i.name, 'data-img': i.logo } })));
      const product = el('select', { className: 'select select--block', attrs: { id: 'no-product' } });
      const card = el('select', { className: 'select select--block', attrs: { id: 'no-card' } });
      const amount = el('input', { className: 'input u-num', attrs: { id: 'no-amount', inputmode: 'decimal', maxlength: '9', value: values.amount, placeholder: '10' } });
      const source = radios('source', 'How to pay', [['crypto', 'Send a crypto payment', 'You get an address for this order alone and pay it'], ['partner_balance', 'Pay from your balance', `Paid the moment you order. ${fmt.money(balance.total())} USDT in your wallets.`]]);
      const network = radios('network', 'Pay with', Object.entries(NETWORKS).map(([k, n]) => [k, n.label, `${n.desc} Your wallet: ${fmt.money(walletOf(k).balance)} USDT.`]));
      const ownFee = el('input', { className: 'input u-num', attrs: { id: 'no-fee', inputmode: 'decimal', maxlength: '12', value: values.ownFee, placeholder: '0' } });
      const line1 = el('input', { className: 'input', attrs: { id: 'no-line1', maxlength: '80', value: values.line1, autocomplete: 'off', placeholder: '12 Marina Walk, Apt 1804' } });
      const city = el('input', { className: 'input', attrs: { id: 'no-city', maxlength: '40', value: values.city, autocomplete: 'off', placeholder: 'Dubai' } });
      const postal = el('input', { className: 'input', attrs: { id: 'no-postal', maxlength: '10', value: values.postal, autocomplete: 'off', placeholder: '00000' } });
      const country = el('select', { className: 'select select--block', attrs: { id: 'no-country' } }, Portal.countryOptions({ selected: values.country, placeholder: 'Select a country' }));
      const pays = el('div', { className: 'co-quote', attrs: { 'aria-live': 'polite' } });

      const n = (i, title) => el('span', { className: 'co-num' }, [el('span', { className: 'co-num__dot', text: String(i) }), title]);
      const productField = field('no-product', '', product, 'The card the issuer opens. Its own fee is part of the price below.');
      const cardField = field('no-card', '', card, 'Only active cards can be topped up.');
      productField.querySelector('label').append(n(1, 'Card product'));
      cardField.querySelector('label').append(n(1, 'Card to top up'));
      const amountField = field('no-amount', '', el('div', { className: 'input-affix input-affix--suffix' }, [amount, el('span', { className: 'input-affix__addon', text: 'USD' })]), `This is what lands on the card. ${AMOUNT_MIN} to ${fmt.count(AMOUNT_MAX)} USD.`);
      const feeField = field('no-fee', '', el('div', { className: 'input-affix input-affix--suffix' }, [ownFee, el('span', { className: 'input-affix__addon', text: 'USDT' })]), 'What you charge your own customer, on top of everything below. Leave at 0 to charge nothing.');
      const networkGroup = group('', network);
      const sourceGroup = group('', source);
      sourceGroup.firstChild.append(n(3, 'How to pay'));
      networkGroup.firstChild.append(n(4, 'Pay with'));
      const shipping = el('section', { className: 'drawer__section' }, [
        el('h3', { className: 'drawer__section-title', text: 'Shipping address' }),
        el('div', { className: 'form-grid form-grid--2' }, [
          el('div', { className: 'span-2' }, [field('no-line1', 'Street address', line1)]),
          field('no-city', 'City', city),
          field('no-postal', 'Postal code', postal),
          el('div', { className: 'span-2' }, [field('no-country', 'Country', country)]),
        ]),
      ]);

      const kindNow = () => kind.querySelector('input:checked').value;
      const holderNow = () => cardholders.find((h) => h.id === holder.value);
      const productNow = () => issuerOf(issuer.value)?.products.find((p) => p.id === product.value);
      const cardNow = () => cards.find((c) => c.id === card.value);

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
        if (h && !country.value) country.value = h.country;
      }
      function refresh() {
        const top = kindNow() === 'top_up';
        productField.hidden = top;
        cardField.hidden = !top;
        const crypto = source.querySelector('input:checked').value === 'crypto';
        shipping.hidden = top || productNow()?.type !== 'physical';
        const amt = Number(amount.value);
        const fee = FEE.test(ownFee.value.trim()) ? Number(ownFee.value) : 0;
        if (!AMOUNT.test(amount.value.trim()) || amt < AMOUNT_MIN) { pays.replaceChildren(el('p', { className: 't-meta', text: `Enter an opening balance of at least ${AMOUNT_MIN} USD to see the price.` })); return; }
        const q = quote({ kind: top ? 'top_up' : 'issuance', amount: amt, cardFee: productNow()?.cardFee || 0, ownFee: fee });
        pays.replaceChildren(el('p', { className: 'co-quote__title', text: 'What the customer pays' }), sums([
          ['Funding the card', usdt(q.funding)],
          ['Includes exchange fee', usdt(q.exchangeFee), { sub: true }],
          top ? null : ['Card issuance fee', usdt(q.cardFee)],
          top ? null : ['Service fee · issuance', usdt(q.serviceIssuanceFee)],
          ['Service fee · deposit (10.23%)', usdt(q.serviceDepositFee)],
          fee ? ['Your own fee', usdt(q.partnerOwnFee)] : null,
          ['Platform total', usdt(q.owed), { total: true }],
        ]));
      }

      fillHolders();
      fillForHolder();
      holder.addEventListener('change', () => { values.productId = ''; values.cardId = ''; fillForHolder(); refresh(); });
      [kind, source, network].forEach((g) => g.addEventListener('change', refresh));
      [product, card].forEach((s) => s.addEventListener('change', refresh));
      [amount, ownFee].forEach((i) => i.addEventListener('input', refresh));
      refresh();

      drawer.setTitle('New card order');
      drawer.setSubtitle('Only cardholders with verified KYC can receive a card');
      drawer.setBody([
        group('What to order', kind),
        el('div', { className: 'form-grid form-grid--2' }, [
          el('div', { className: 'span-2' }, [field('no-holder', 'Cardholder', holder, 'Only verified cardholders are listed. Search by name or email.')]),
          el('div', { className: 'span-2' }, [field('no-issuer', 'Issuer', issuer, 'Set from the cardholder.')]),
        ]),
        el('div', { className: 'co-steps' }, [productField, cardField]),
        amountField,
        sourceGroup,
        networkGroup,
        feeField,
        pays,
        shipping,
      ]);
      amountField.querySelector('label').append(n(2, 'Opening balance'));
      feeField.querySelector('label').append(n(5, 'Your own fee'));

      drawer.setFooter([
        btn('Cancel', { attrs: { 'data-dialog-close': '' } }),
        btn('Review order', { variant: 'primary', onClick: () => {
          const top = kindNow() === 'top_up';
          const physical = !top && productNow()?.type === 'physical';
          const crypto = source.querySelector('input:checked').value === 'crypto';
          const amt = amount.value.trim();
          const q = quote({ kind: top ? 'top_up' : 'issuance', amount: Number(amt) || 0, cardFee: productNow()?.cardFee || 0, ownFee: Number(ownFee.value) || 0 });
          const checks = [
            [holder, Portal.fieldError(holder, holderNow() ? '' : 'Select a verified cardholder.')],
            top ? [card, Portal.fieldError(card, cardNow() ? '' : 'This cardholder has no active card to top up.')] : [product, Portal.fieldError(product, productNow() ? '' : 'Select a card product.')],
            [amount, Portal.fieldError(amount, AMOUNT.test(amt) && Number(amt) >= AMOUNT_MIN && Number(amt) <= AMOUNT_MAX ? '' : `Enter an amount between ${AMOUNT_MIN} and ${fmt.count(AMOUNT_MAX)} USD.`)],
            [ownFee, Portal.fieldError(ownFee, FEE.test(ownFee.value.trim()) ? '' : 'Enter 0 or a positive amount, up to 6 decimal places.')],
            [amount, crypto || Number(q.owed) <= walletOf(network.querySelector('input:checked').value).balance ? true : Portal.fieldError(amount, `Your ${NETWORKS[network.querySelector('input:checked').value].label} wallet (${fmt.money(walletOf(network.querySelector('input:checked').value).balance)} USDT) does not cover ${usdt(q.owed)}. Pick the other wallet or pay with crypto.`)],
            ...(physical ? [
              [line1, Portal.fieldError(line1, line1.value.trim().length >= 4 ? '' : 'Enter the street and number.')],
              [city, Portal.fieldError(city, city.value.trim().length >= 2 ? '' : 'Enter a city.')],
              [postal, Portal.fieldError(postal, POSTAL.test(postal.value.trim()) ? '' : 'Enter a postal code (3 to 10 letters or digits).')],
              [country, Portal.fieldError(country, country.value ? '' : 'Select a country.')],
            ] : []),
          ];
          const invalid = checks.find(([, ok]) => !ok);
          if (invalid) { invalid[0].focus(); return; }
          Object.assign(values, {
            kind: top ? 'top_up' : 'issuance', cardholderId: holder.value, cardId: top ? card.value : '', productId: top ? '' : product.value,
            amount: String(Number(amt)), source: source.querySelector('input:checked').value, network: network.querySelector('input:checked').value,
            ownFee: String(Number(ownFee.value)), line1: line1.value.trim(), city: city.value.trim(), postal: postal.value.trim().toUpperCase(), country: country.value,
          });
          reviewStep();
        } }),
      ]);
      (prefill ? amount : holder).focus();
    }

    function productOf() {
      const h = cardholders.find((x) => x.id === values.cardholderId);
      const list = issuerOf(h.issuer).products;
      if (values.kind === 'top_up') { const c = cards.find((x) => x.id === values.cardId); return list.find((p) => p.name === c.product) || list[0]; }
      return list.find((p) => p.id === values.productId);
    }

    function reviewStep() {
      const h = cardholders.find((x) => x.id === values.cardholderId);
      const p = productOf();
      const q = quote({ kind: values.kind, amount: Number(values.amount), cardFee: p.cardFee, ownFee: Number(values.ownFee) });
      const crypto = values.source === 'crypto';
      drawer.setTitle('Review order');
      drawer.setSubtitle(`For ${h.name}`);
      drawer.setBody([
        el('p', { className: 't-meta', text: crypto ? `After you confirm you get a ${values.network} address for this order. ${h.issuer} opens the card once the money arrives.` : `${usdt(q.owed)} is taken from your balance now. ${h.issuer} opens the card right away.` }),
        kv([
          ['Cardholder', `${h.name} · ${h.email}`],
          ['Issuer', issuerLabel(h.issuer, `${h.issuer} · ${issuerOf(h.issuer).program}`)],
          values.kind === 'top_up' ? ['Card', `•••• ${cards.find((c) => c.id === values.cardId).last4} · ${p.name}`] : ['Card product', `${p.name} · ${fmt.humanize(p.type)}`],
          [values.kind === 'top_up' ? 'Added to the card' : 'Opening balance', `${values.amount} USD`],
          ['Paid with', crypto ? NETWORKS[values.network].label : `Your balance · ${NETWORKS[values.network].label} wallet`],
          values.kind === 'issuance' && p.type === 'physical' ? ['Ship to', withFlag(values.country, `${values.line1}, ${values.city} ${values.postal}, ${countryName(values.country)}`)] : null,
        ]),
        section('What the customer pays', [sums([
          ['Funding the card', usdt(q.funding)],
          values.kind === 'issuance' ? ['Card issuance fee', usdt(q.cardFee)] : null,
          values.kind === 'issuance' ? ['Service fee · issuance', usdt(q.serviceIssuanceFee)] : null,
          ['Service fee · deposit (10.23%)', usdt(q.serviceDepositFee)],
          Number(values.ownFee) ? ['Your own fee', usdt(q.partnerOwnFee)] : null,
          ['Platform total', usdt(q.owed), { total: true }],
        ])]),
      ]);
      drawer.setFooter([
        btn('Back', { onClick: detailsStep }),
        btn(crypto ? 'Create order and get address' : `Pay ${usdt(q.owed)} from balance`, { variant: 'primary', onClick: () => create(p, q) }),
      ]);
    }

    async function create(p, q) {
      drawer.el.querySelector('.drawer__foot .btn--primary').setAttribute('aria-busy', 'true');
      const h = cardholders.find((x) => x.id === values.cardholderId);
      const crypto = values.source === 'crypto';
      const now = nowIso();
      const order = {
        id: uuid(), requestId: `ord-${Date.now()}-${randomHex(3)}`, kind: values.kind,
        status: crypto ? 'awaiting_payment' : 'paid', fulfilment: crypto ? 'pending' : 'processing',
        paymentSource: values.source, network: values.network, cardholderId: h.id, issuer: h.issuer,
        productId: p.id, product: p.name, type: p.type, amount: values.amount, amountCurrency: 'USD', ...q,
        currency: 'USDT', received: crypto ? null : q.owed, address: crypto ? (values.network === 'TRON' ? `TUL${randomHex(15)}x` : `0x${randomHex(20)}`) : null,
        remark: values.kind === 'top_up' ? `Top-up ORD-${Date.now()}` : null, created: now, updated: now, paidAt: crypto ? null : now,
        cardId: values.kind === 'top_up' ? values.cardId : null, tracking: null, failure: null,
        shipping: values.kind === 'issuance' && p.type === 'physical' ? { line1: values.line1, city: values.city, postal: values.postal, country: values.country } : null,
        events: [{ title: values.kind === 'top_up' ? 'Top-up ordered' : 'Card ordered', desc: `card_order.status_updated · ${crypto ? `awaiting ${q.owed} USDT on ${values.network}` : 'paid from your balance'} · by pocket@pocket.com`, time: now, tone: '' }],
      };
      if (!crypto) {
        order.events.push({ title: 'Payment confirmed', desc: 'Taken from your partner balance', time: now, tone: 'success' });
        const wallet = walletOf(values.network);
        wallet.balance = Math.round((wallet.balance - Number(q.owed)) * 1e8) / 1e8;
        balance.movements.unshift({ id: `mv_${randomHex(5)}`, time: now, kind: values.kind === 'top_up' ? 'top_up' : 'card_order', network: values.network, amount: -Number(q.owed), after: wallet.balance, reference: order.requestId, orderId: order.id });
      }
      await Portal.request(order, { delay: 600 });
      orders.unshift(order);
      renderKpis();
      apply();
      Portal.toast(crypto ? 'Order created. Send the payment to finish.' : 'Order paid from your balance');
      if (crypto) payStep(order, drawer);
      else showOrder(order, drawer);
    }
  }

  $('[data-new-order]').addEventListener('click', () => newOrder());

  /* Search palette entries + deep links ----------------------------------------------------- */
  Portal.searchIndex = orders.slice(0, 40).map((o) => ({ label: `${kindLabel(o)} · ${holderOf(o).name}`, hint: `${o.amount} ${o.amountCurrency} · ${o.issuer} · ${STATE_LABEL[stateOf(o)]}`, run: () => openOrder(o) }));
  const deepOrder = orders.find((o) => o.id === params.get('order'));
  if (params.get('new') === '1') window.setTimeout(() => newOrder({ holderId: params.get('cardholder'), cardId: params.get('card') }), 400);
  else if (deepOrder) window.setTimeout(() => openOrder(deepOrder), 400);
})();
