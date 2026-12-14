/*
 * Transactions: filterable ledger + payment detail drawer (timeline, next step, refunds, fees,
 * provider reference, webhooks, raw payload) with refund and cancel actions.
 * Refund: POST /payments/{requestId}/refunds, only while PAID or PARTIALLY_REFUNDED, up to refundableAmount.
 * Cancel: POST /payments/{requestId}/cancel (no body), only on a PENDING payment whose offering's related has CANCEL.
 * URL filters (?status=failed&q=ORD-10489) let other pages deep-link, e.g. from an Overview alert.
 */
(function () {
  'use strict';

  const Portal = window.Portal;
  const { el, btn, iconEl, fmt } = Portal;
  const payments = Portal.data.payments;
  const { gatewayLabels, methodLabels, chainLabels, refundSummary } = Portal.data;
  const refunds = Portal.data.refunds || [];
  /* Status tabs group the eight PaymentStatus values. */
  const GROUPS = { failed: ['failed', 'rejected', 'error'], refunded: ['refunded', 'partially_refunded'] };
  const inGroup = (p, status) => status === 'all' || p.status === status || (GROUPS[status] || []).includes(p.status);
  const NOW = Date.UTC(2026, 10, 27, 12);
  const $ = (s, scope = document) => scope.querySelector(s);

  const filters = { q: '', status: 'all', route: '', method: '', range: '30' };
  const params = new URLSearchParams(window.location.search);
  ['q', 'status', 'route', 'method', 'range'].forEach((key) => { if (params.get(key)) filters[key] = params.get(key).slice(0, 80); });

  /* Table --------------------------------------------------------------------- */
  const table = Portal.dataTable($('[data-table]'), {
    pageSize: 12,
    onRowClick: openPayment,
    rowLabel: (p) => `payment ${p.id}`,
    empty: { icon: 'search', title: 'No payments match these filters', text: 'Try a wider date range or clear the filters.', action: btn('Clear filters', { onClick: clearFilters }) },
    columns: [
      { label: 'Request ID', filter: { type: 'text', value: (p) => p.id }, render: (p) => Portal.copyable(p.id, { label: 'Copy request ID' }) },
      { label: 'Order ref', filter: { type: 'text', value: (p) => p.ref, placeholder: 'e.g. ORD-10489' }, render: (p) => el('span', { className: 'u-muted', text: p.ref }) },
      { label: 'Customer', filter: { type: 'text', value: (p) => p.customer, placeholder: 'Name or email' }, render: (p) => el('span', { className: 'u-muted', text: p.customer }) },
      { label: 'Gateway', filter: { type: 'options', value: (p) => p.route }, render: (p) => el('span', { text: p.route }) },
      { label: 'Method', render: (p) => el('span', { className: 'u-muted', text: methodLabels[p.method] }) },
      { label: 'Status', filter: { type: 'options', value: (p) => p.status }, render: (p) => Portal.badge(p.status) },
      { label: 'Amount', num: true, filter: { type: 'number', value: (p) => p.amount }, render: (p) => el('span', {}, [fmt.money(p.amount), el('span', { className: 'amount__currency', text: ` ${p.currency}` })]) },
      { label: 'Date', num: true, filter: { type: 'date', value: (p) => p.created }, render: (p) => el('span', { className: 'u-muted', text: fmt.dateTime(p.created) }) },
      { label: 'Action', render: (p) => btn('View receipt', { variant: 'ghost', size: 'sm', attrs: { 'aria-label': `View receipt for ${p.ref}` }, onClick: () => openReceipt(p) }) },
    ],
  });

  function inRange(p) {
    const days = Number(filters.range);
    return !days || NOW - new Date(p.created).getTime() <= days * 86400000;
  }

  function matches(p, { ignoreStatus = false } = {}) {
    const q = filters.q.trim().toLowerCase();
    return (!q || [p.id, p.ref, p.customer, p.providerRef].some((v) => v.toLowerCase().includes(q)))
      && (ignoreStatus || inGroup(p, filters.status))
      && (!filters.route || p.gatewayKey === filters.route)
      && (!filters.method || p.method === filters.method)
      && inRange(p);
  }

  function apply() {
    const base = payments.filter((p) => matches(p, { ignoreStatus: true }));
    document.querySelectorAll('[data-count]').forEach((node) => {
      const status = node.dataset.count;
      node.textContent = fmt.count(base.filter((p) => inGroup(p, status)).length);
    });
    table.setRows(base.filter((p) => inGroup(p, filters.status)));
    $('[data-clear]').hidden = !(filters.q || filters.status !== 'all' || filters.route || filters.method || filters.range !== '30');
  }

  function syncControls() {
    $('[data-filter="q"]').value = filters.q;
    $('[data-filter="route"]').value = filters.route;
    $('[data-filter="method"]').value = filters.method;
    $('[data-filter="range"]').value = filters.range;
    $('[data-filter="status"]').portalSelect?.(filters.status);
  }

  function clearFilters() {
    Object.assign(filters, { q: '', status: 'all', route: '', method: '', range: '30' });
    syncControls();
    apply();
  }

  let searchTimer;
  $('[data-filter="q"]').addEventListener('input', (event) => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => { filters.q = event.target.value; apply(); }, 150);
  });
  ['route', 'method', 'range'].forEach((key) => $(`[data-filter="${key}"]`).addEventListener('change', (event) => { filters[key] = event.target.value; apply(); }));
  $('[data-filter="status"]').addEventListener('segmented:change', (event) => { filters.status = event.detail.value; apply(); });
  $('[data-clear]').addEventListener('click', clearFilters);

  $('[data-export]').addEventListener('click', () => {
    Portal.downloadCsv('transactions.csv', [
      { label: 'request_id', value: (p) => p.id }, { label: 'reference_id', value: (p) => p.ref },
      { label: 'status', value: (p) => p.status.toUpperCase() }, { label: 'amount', value: (p) => p.amount },
      { label: 'currency', value: (p) => p.currency }, { label: 'fee', value: (p) => p.fee },
      { label: 'gateway_key', value: (p) => p.gatewayKey }, { label: 'offering_id', value: (p) => p.offering || '' },
      { label: 'method', value: (p) => p.method }, { label: 'chain', value: (p) => p.chain || '' },
      { label: 'forwarding', value: (p) => p.forwarding }, { label: 'created_at', value: (p) => p.created },
      { label: 'completed_at', value: (p) => p.completedAt || '' },
    ], table.rows);
  });

  Portal.lazy.register('transactions', {
    fetch: () => Portal.request(payments),
    render: () => {
      syncControls();
      apply();
      // ?open=req_… (from Payment links) opens that payment's drawer.
      const target = params.get('open') && payments.find((p) => p.id === params.get('open'));
      if (target) openPayment(target);
    },
  });

  /* Payment detail drawer --------------------------------------------------------- */
  const kv = (pairs) => el('dl', { className: 'kv' }, pairs.flatMap(([k, v]) => [el('dt', { text: k }), el('dd', {}, [v])]));

  /* GET /dashboard/payments/{requestId}: only the fields the API returns (fee, customer and provider reference are not). */
  function payload(p) {
    return {
      requestId: p.id, referenceId: p.ref, offeringId: p.offering, gatewayKey: p.gatewayKey, method: p.method,
      amount: p.amount, currency: p.currency, chain: p.chain, forwarding: p.forwarding, status: p.status.toUpperCase(),
      checkoutReturnUrl: p.checkoutReturnUrl, createdAt: p.created, completedAt: p.completedAt,
      ...(p.next.length ? { next: p.next } : {}),
    };
  }

  const refundsOf = (p) => refunds.filter((r) => r.paymentId === p.id);
  const REFUND_EVENT = { pending: ['Refund requested', 'warning'], refunded: ['Refunded', ''], failed: ['Refund failed', 'danger'], cancelled: ['Refund cancelled', ''], error: ['Refund error', 'danger'] };
  /* The payment's own events plus its refunds, oldest first. */
  function events(p) {
    const extra = refundsOf(p).map((r) => ({ title: REFUND_EVENT[r.status][0], desc: `${fmt.money(r.amount)} ${r.currency} · ${r.id}${r.reason ? ` · ${r.reason}` : ''}`, time: r.completedAt || r.created, tone: REFUND_EVENT[r.status][1] }));
    return [...p.events, ...extra].sort((a, b) => a.time.localeCompare(b.time));
  }

  /* next[0] of a PENDING payment: what the customer has to do now. */
  function nextSection(p) {
    const n = p.next[0];
    if (!n) return null;
    const rows = n.type === 'REDIRECT'
      ? [['Type', 'REDIRECT'], ['Send the customer to', Portal.copyable(n.url, { label: 'Copy payment page URL' })]]
      : [['Type', n.type], ['Address', Portal.copyable(n.address, { label: 'Copy address' })], ['Exact amount', `${n.amount} USDT (network fee included)`], ['Network', n.chainName]];
    return el('section', { className: 'drawer__section' }, [
      el('h3', { className: 'drawer__section-title', text: 'Next step for the customer' }),
      kv(rows),
      n.type === 'DISPLAY_ADDRESS' ? el('div', { className: 'note note--warning' }, [iconEl('alert'), el('span', { text: `Send only USDT on ${n.chainName} to this address. Any other token or network will be lost.` })]) : null,
    ]);
  }

  function refundsSection(p) {
    const list = refundsOf(p);
    if (!list.length && !(p.related && p.related.REFUND)) return null;
    const s = refundSummary(p);
    return el('section', { className: 'drawer__section' }, [
      el('div', { className: 'field__row' }, [el('h3', { className: 'drawer__section-title', text: 'Refunds' }), el('a', { className: 'btn btn--ghost btn--sm', attrs: { href: `refunds.html?q=${encodeURIComponent(p.id)}` } }, ['Open refunds', iconEl('arrow-right')])]),
      kv([
        ['Refunded', `${fmt.money(s.refundedAmount)} ${p.currency}`],
        ['Pending', `${fmt.money(s.refundPendingAmount)} ${p.currency}`],
        ['Still refundable', `${fmt.money(s.refundableAmount)} ${p.currency}`],
      ]),
      list.length ? el('ul', { className: 'rows' }, list.map((r) => el('li', { className: 'rows__item' }, [
        el('span', { className: 'u-mono', text: r.id }),
        el('span', { className: 'rows__meta' }, [el('span', { className: 'u-muted', text: `${fmt.money(r.amount)} ${r.currency}` }), Portal.badge(r.status)]),
      ]))) : null,
    ]);
  }

  /* Round 12: payments made through a payment link show the link and the checkout the customer opened. */
  function linkSection(p) {
    const hit = Portal.data.paymentLinkFor ? Portal.data.paymentLinkFor(p.id) : null;
    if (!hit) return null;
    const { link, payment } = hit;
    return el('section', { className: 'drawer__section' }, [
      el('div', { className: 'field__row' }, [el('h3', { className: 'drawer__section-title', text: 'Payment link & customer' }), Portal.badge(payment.status === 'created' ? 'open' : payment.status, payment.status === 'created' ? 'Checkout created' : undefined)]),
      kv([
        ['Customer name', payment.customer.name || el('span', { className: 'u-muted', text: 'Not given' })],
        ['Customer email', el('a', { className: 'inline-link', text: payment.customer.email, attrs: { href: `mailto:${payment.customer.email}` } })],
        ['Checkout opened', fmt.dateTime(payment.createdAt)],
        ['Checkout amount', `${fmt.money(payment.amount)} ${payment.currency}`],
        ['Attempt', `#${payment.attempt}`],
      ]),
      el('hr', { className: 'drawer__rule' }),
      kv([
        ['Payment link', el('span', { className: 'chips' }, [el('b', { text: link.title }), Portal.badge(link.status, link.status === 'active' ? 'Active' : 'Disabled')])],
        ['Link created', fmt.dateTime(link.createdAt)],
        ['Amount on the link', Portal.data.paymentLinkAmount(link)],
        ['Way of paying', link.method.label],
        ['Link usage', `${link.stats.paid} paid of ${link.stats.opened} opened · ${fmt.money(link.stats.paidTotal)} ${link.currency} received`],
        ['Link', Portal.copyable(link.url, { label: 'Copy link' })],
      ]),
      el('a', { className: 'btn btn--ghost btn--sm', attrs: { href: 'payment-links.html' } }, ['Open payment links', iconEl('arrow-right')]),
    ]);
  }

  function detailBody(p) {
    return [
      el('div', { className: 'amount-hero' }, [
        el('span', { className: 'amount-hero__value', text: fmt.money(p.amount) }),
        el('span', { className: 'amount-hero__currency', text: p.currency }),
        Portal.badge(p.status),
      ]),
      p.status === 'error' ? el('div', { className: 'note note--danger' }, [iconEl('x-circle'), el('span', { text: 'The provider sent an answer we could not act on. This payment needs a person: ask support with the request ID.' })]) : null,
      nextSection(p),
      el('section', { className: 'drawer__section' }, [
        el('h3', { className: 'drawer__section-title', text: 'Timeline' }),
        el('ol', { className: 'timeline' }, events(p).map((e) => el('li', { className: `timeline__item${e.tone ? ` timeline__item--${e.tone}` : ''}` }, [
          el('span', { className: 'timeline__dot', attrs: { 'aria-hidden': 'true' } }),
          el('span', {}, [el('p', { className: 'timeline__title', text: e.title }), el('p', { className: 'timeline__desc', text: e.desc })]),
          el('time', { className: 'timeline__time', text: fmt.dateTime(e.time), attrs: { datetime: e.time } }),
        ]))),
      ]),
      el('section', { className: 'drawer__section' }, [
        el('h3', { className: 'drawer__section-title', text: 'Details' }),
        kv([
          ['Request ID', Portal.copyable(p.id)],
          ['Reference', Portal.copyable(p.ref, { mono: false })],
          ['Offering', p.offering ? el('span', { className: 'chip chip--mono', text: p.offering }) : el('span', { className: 'u-muted', text: 'Not published for the blockchain rail' })],
          ['Route', `${p.route} (${p.gatewayKey})`],
          ['Method', `${methodLabels[p.method]} (${p.method})`],
          ['Chain', p.chain ? `${chainLabels[p.chain] || p.chain} (${p.chain})` : el('span', { className: 'u-muted', text: 'None' })],
          ['Forwarding', p.forwarding === 'BLOCKCHAIN_RAIL' ? 'Paid out to your address on the blockchain rail (BLOCKCHAIN_RAIL)' : 'Stays at the provider (PROVIDER)'],
          ['Provider reference', Portal.copyable(p.providerRef)],
          ['Customer email', p.customer],
          ['Created', fmt.dateTime(p.created)],
          ['Completed', p.completedAt ? fmt.dateTime(p.completedAt) : el('span', { className: 'u-muted', text: 'Not final yet' })],
        ]),
      ]),
      refundsSection(p),
      linkSection(p),
      el('section', { className: 'drawer__section' }, [
        el('h3', { className: 'drawer__section-title', text: 'Amounts' }),
        kv([
          ['Amount', `${fmt.money(p.amount)} ${p.currency}`],
          ['Processing fee', `${fmt.money(p.fee)} ${p.currency}`],
          ['Net', p.status === 'paid' ? `${fmt.money(p.net)} ${p.currency}` : 'Not settled'],
        ]),
      ]),
      el('section', { className: 'drawer__section' }, [
        el('div', { className: 'field__row' }, [el('h3', { className: 'drawer__section-title', text: 'Webhooks sent' }), el('a', { className: 'btn btn--ghost btn--sm', attrs: { href: 'webhooks.html' } }, ['Open webhooks', iconEl('arrow-right')])]),
        p.webhooks.length ? null : el('p', { className: 't-meta', text: 'None yet: a webhook is sent when the status changes.' }),
        el('ul', { className: 'rows' }, p.webhooks.map((w) => el('li', { className: 'rows__item' }, [
          el('span', { className: 'u-mono', text: w.event }),
          el('span', { className: 'rows__meta' }, [el('span', { className: 'u-muted', text: `HTTP ${w.code} · ${fmt.time(w.time)}` }), Portal.badge(w.status)]),
        ]))),
      ]),
      el('section', { className: 'drawer__section' }, [
        el('h3', { className: 'drawer__section-title', text: 'Raw response' }),
        Portal.codePanel('GET /dashboard/payments/' + p.id, payload(p)),
      ]),
    ];
  }

  function actionsFor(p, drawer) {
    const actions = [];
    if (Number(refundSummary(p).refundableAmount) > 0) actions.push(btn('Refund', { iconName: 'refund', onClick: () => refundForm(p, drawer) }));
    if (p.status === 'pending' && p.related.CANCEL) actions.push(btn('Cancel payment', { variant: 'danger', onClick: () => cancelPayment(p, drawer) }));
    if (GROUPS.failed.includes(p.status)) actions.push(el('a', { className: 'btn', attrs: { href: `support.html?request=${encodeURIComponent(p.id)}` } }, [iconEl('support'), 'Ask support']));
    return [btn('Close', { attrs: { 'data-dialog-close': '' } }), ...actions];
  }

  function openPayment(p) {
    const drawer = Portal.drawer.open({ title: `Payment ${p.ref}`, subtitle: `${p.route} · ${fmt.dateTime(p.created)}` });
    drawer.setBody(detailBody(p));
    drawer.setFooter(actionsFor(p, drawer));
  }

  /* Receipt: what the customer was charged, as in the real portal's "View Receipt". Download gives a plain-text copy. */
  function receiptRows(p) {
    return [
      ['Request ID', p.id], ['Order ref', p.ref], ['Status', Portal.badge(p.status)],
      ['Amount', `${fmt.money(p.amount)} ${p.currency}`], ['Gateway', p.route], ['Method', methodLabels[p.method]],
      ...(p.chain ? [['Network', chainLabels[p.chain] || p.chain]] : []),
      ['Customer', p.customer || '—'], ['Created', fmt.dateTime(p.created)],
      ...(p.completedAt ? [['Completed', fmt.dateTime(p.completedAt)]] : []),
    ];
  }

  function openReceipt(p) {
    const drawer = Portal.drawer.open({ title: 'Receipt', subtitle: `${p.ref} · ${fmt.dateTime(p.created)}` });
    drawer.setBody([
      el('div', { className: 'amount-hero' }, [
        el('span', { className: 'amount-hero__value', text: fmt.money(p.amount) }),
        el('span', { className: 'amount-hero__currency', text: p.currency }),
      ]),
      el('section', { className: 'drawer__section' }, [el('h3', { className: 'drawer__section-title', text: 'Receipt' }), kv(receiptRows(p))]),
    ]);
    const download = () => {
      const text = receiptRows(p).map(([k, v]) => `${k}: ${typeof v === 'string' ? v : p.status.toUpperCase()}`).join('\n');
      const url = URL.createObjectURL(new Blob([`Payment receipt\n\n${text}\n`], { type: 'text/plain' }));
      const a = el('a', { attrs: { href: url, download: `receipt-${p.id}.txt` } });
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    drawer.setFooter([
      btn('Close', { attrs: { 'data-dialog-close': '' } }),
      btn('Open payment', { onClick: () => { drawer.close(); openPayment(p); } }),
      btn('Download', { variant: 'primary', iconName: 'download', onClick: download }),
    ]);
  }

  async function cancelPayment(p, drawer) {
    const ok = await Portal.confirm({
      title: 'Cancel this payment?', tone: 'danger', confirmLabel: 'Cancel payment', cancelLabel: 'Keep payment',
      message: 'The deposit address stops accepting money. If money has already arrived the cancel is refused (409). This cannot be undone.',
      details: [['Request ID', p.id], ['Amount', `${fmt.money(p.amount)} ${p.currency}`], ['Call', `POST /payments/${p.id}/cancel`]],
    });
    if (!ok) return;
    p.status = 'cancelled';
    p.completedAt = new Date(NOW).toISOString();
    p.next = [];
    p.events.push({ title: 'Payment cancelled', desc: 'Cancelled from Portal by pocket@pocket.com (POST /payments/{requestId}/cancel)', time: p.completedAt, tone: '' });
    drawer.setBody(detailBody(p));
    drawer.setFooter(actionsFor(p, drawer));
    apply();
    Portal.toast('Payment cancelled');
  }

  function refundForm(p, drawer) {
    const s = refundSummary(p);
    const max = s.refundableAmount;
    const requestId = Portal.data.newRefundRequestId();
    const amount = el('input', { className: 'input u-num', attrs: { id: 'rf-amount', inputmode: 'decimal', value: max, placeholder: max, maxlength: '12', disabled: true } });
    const reason = el('input', { className: 'input', attrs: { id: 'rf-reason', maxlength: '200', autocomplete: 'off', placeholder: 'Customer returned the item' } });
    const credit = el('input', { className: 'input', attrs: { id: 'rf-credit', maxlength: '64', autocomplete: 'off', placeholder: 'CN-2026-0031' } });
    const type = el('div', { className: 'radio-cards radio-cards--2', attrs: { role: 'radiogroup', 'aria-label': 'Refund type' } }, [['full', 'Everything refundable', `${fmt.money(max)} ${p.currency}`], ['partial', 'Part of it', 'Choose an amount']].map(([v, t, d]) => el('label', { className: 'radio-card' }, [
      el('input', { attrs: { type: 'radio', name: 'refund-type', value: v, checked: v === 'full' } }),
      el('span', { className: 'radio-card__body' }, [el('span', { className: 'radio-card__title', text: t }), el('span', { className: 'radio-card__desc', text: d })]),
      el('span', { className: 'radio-card__dot', attrs: { 'aria-hidden': 'true' } }),
    ])));
    type.addEventListener('change', (event) => {
      amount.disabled = event.target.value === 'full';
      if (amount.disabled) amount.value = max; else { amount.value = ''; amount.focus(); }
    });
    const back = () => { drawer.setTitle(`Payment ${p.ref}`); drawer.setBody(detailBody(p)); drawer.setFooter(actionsFor(p, drawer)); };
    drawer.setTitle(`Refund ${p.ref}`);
    drawer.setBody([
      el('p', { className: 't-meta', text: `Refunds go back to the original ${p.method === 'FIAT_CARD' ? 'card' : 'wallet'} through ${p.route}. Already refunded ${fmt.money(s.refundedAmount)}, pending ${fmt.money(s.refundPendingAmount)}: up to ${fmt.money(max)} ${p.currency} can still be refunded.` }),
      type,
      el('div', { className: 'form-grid form-grid--2' }, [
        el('div', { className: 'field' }, [el('label', { className: 'field__label', text: `Amount (${p.currency})`, attrs: { for: 'rf-amount' } }), amount]),
        el('div', { className: 'field' }, [el('label', { className: 'field__label', text: 'Credit note / reference (optional)', attrs: { for: 'rf-credit' } }), credit]),
        el('div', { className: 'field span-2' }, [el('label', { className: 'field__label', text: 'Reason (optional)', attrs: { for: 'rf-reason' } }), reason, el('p', { className: 'field__help', text: `Free text, passed to ${p.route} as refundReason.` })]),
      ]),
    ]);
    drawer.setFooter([
      btn('Back', { onClick: back }),
      btn('Review refund', { variant: 'primary', onClick: async () => {
        const value = amount.value.trim();
        const valid = /^\d{1,9}(\.\d{1,2})?$/.test(value) && Number(value) > 0 && Number(value) <= Number(max);
        if (!Portal.fieldError(amount, valid ? '' : `Enter an amount between 0.01 and ${max}, the amount still refundable.`)) { amount.focus(); return; }
        const ok = await Portal.confirm({
          title: `Refund ${fmt.money(value)} ${p.currency}?`, confirmLabel: 'Send refund',
          message: 'The refund starts as Pending. The payment changes to Refunded or Partially refunded only once the refund completes.',
          details: [['Payment', p.id], ['Refund request ID', requestId], ['Refund', `${fmt.money(value)} ${p.currency}`], ['Credit note', credit.value.trim() || 'None'], ['Reason', reason.value.trim() || 'Not given']],
        });
        if (!ok) return;
        Portal.data.addRefund(p, { requestId, referenceId: credit.value.trim(), amount: Number(value).toFixed(2), reason: reason.value.trim(), requestedBy: 'pocket@pocket.com' });
        back();
        apply();
        Portal.toast('Refund sent. It is pending.');
      } }),
    ]);
  }

  /* Search palette entries + deep link to a payment ------------------------------------ */
  Portal.searchIndex = payments.slice(0, 40).map((p) => ({ label: p.id, hint: `${p.ref} · ${p.amount} ${p.currency}`, run: () => openPayment(p) }));
  const deepLink = params.get('payment');
  if (deepLink) {
    const target = payments.find((p) => p.id === deepLink);
    if (target) window.setTimeout(() => openPayment(target), 400);
  }
})();
