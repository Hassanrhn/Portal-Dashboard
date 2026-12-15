/*
 * Refunds: money returned to customers on PAID or PARTIALLY_REFUNDED payments.
 * KPI strip (30-day refunded amount, pending, refund rate), filterable refund list, a detail drawer
 * linking back to the original payment, and a three-step "Refund a payment" drawer
 * (pick a payment → amount, reason and credit note → confirm). Deep link: ?refund=<requestId>.
 * Calls POST /payments/{requestId}/refunds (scope REFUNDS) with { offeringId: related.REFUND, requestId,
 * referenceId?, amount, providerParams?: { refundReason } }. A refund may claim up to refundableAmount,
 * which already accounts for refunds in flight. A new refund starts PENDING.
 */
(function () {
  'use strict';

  const Portal = window.Portal;
  const { el, btn, iconEl, fmt } = Portal;
  const refunds = Portal.data.refunds;
  const payments = Portal.data.payments;
  const summary = Portal.data.refundSummary;
  const NOW = Date.UTC(2026, 10, 27, 12);
  const DAY = 86400000;
  const ME = 'pocket@pocket.com';
  const USD_PER = { USD: 1, USDC: 1, USDT: 1, AED: 1 / 3.6725 };
  const AMOUNT_PATTERN = /^\d{1,9}(\.\d{1,2})?$/;
  const FAILED = ['failed', 'cancelled', 'error'];
  const MAX_RESULTS = 8;
  const $ = (s, scope = document) => scope.querySelector(s);

  const filters = { q: '', status: 'all' };
  const params = new URLSearchParams(window.location.search);
  ['q', 'status'].forEach((key) => { if (params.get(key)) filters[key] = params.get(key).slice(0, 80); });

  /* Helpers ------------------------------------------------------------------- */
  const money = (value, currency) => `${fmt.money(value)} ${currency}`;
  const amountCell = (value, currency) => el('span', {}, [fmt.money(value), el('span', { className: 'amount__currency', text: ` ${currency}` })]);
  const paymentHref = (id) => `transactions.html?payment=${encodeURIComponent(id)}`;
  const paymentLink = (id) => el('a', { className: 'inline-link u-mono', text: id, attrs: { href: paymentHref(id) } });
  const kv = (pairs) => el('dl', { className: 'kv' }, pairs.filter(Boolean).flatMap(([k, v]) => [el('dt', { text: k }), el('dd', {}, [v])]));
  const section = (title, children) => el('section', { className: 'drawer__section' }, [el('h3', { className: 'drawer__section-title', text: title }), ...children]);
  const within30 = (iso) => NOW - new Date(iso).getTime() <= 30 * DAY;
  const toUsd = (amount, currency) => Number(amount) * USD_PER[currency];
  const isLive = () => document.documentElement.dataset.env !== 'test';
  const refundableOf = (p) => summary(p).refundableAmount;
  const inGroup = (r, status) => status === 'all' || r.status === status || (status === 'failed' && FAILED.includes(r.status));

  /* KPIs ------------------------------------------------------------------------ */
  function renderKpis() {
    const done = refunds.filter((r) => r.status === 'refunded' && within30(r.completedAt));
    $('[data-kpi="refunded"]').textContent = fmt.money(done.reduce((sum, r) => sum + toUsd(r.amount, r.currency), 0));
    $('[data-kpi-meta="refunded"]').textContent = `${fmt.count(done.length)} refunds completed`;
    const pending = refunds.filter((r) => r.status === 'pending');
    $('[data-kpi="pending"]').textContent = fmt.count(pending.length);
    $('[data-kpi-meta="pending"]').textContent = `${fmt.money(pending.reduce((sum, r) => sum + toUsd(r.amount, r.currency), 0))} USD eq. on its way back`;
    const settled = payments.filter((p) => (p.status === 'paid' || p.status === 'refunded' || p.status === 'partially_refunded') && within30(p.created));
    const refundedPayments = new Set(done.map((r) => r.paymentId));
    const rate = settled.length ? (refundedPayments.size / settled.length) * 100 : 0;
    $('[data-kpi="rate"]').textContent = rate.toFixed(1);
    $('[data-kpi-meta="rate"]').textContent = `${fmt.count(refundedPayments.size)} of ${fmt.count(settled.length)} paid payments`;
  }

  Portal.lazy.register('refund-kpis', {
    fetch: () => Portal.request(refunds),
    render: renderKpis,
  });

  /* Table --------------------------------------------------------------------- */
  const table = Portal.dataTable($('[data-table]'), {
    pageSize: 12,
    onRowClick: openRefund,
    rowLabel: (r) => `refund ${r.id}`,
    empty: { icon: 'refund', title: 'No refunds match these filters', text: 'Try another status or clear the search.', action: btn('Clear filters', { onClick: clearFilters }) },
    columns: [
      { label: 'Refund request ID', filter: { type: 'text', value: (r) => r.id }, render: (r) => Portal.copyable(r.id, { label: 'Copy refund request ID' }) },
      { label: 'Payment', filter: { type: 'text', value: (r) => r.paymentId }, render: (r) => paymentLink(r.paymentId) },
      { label: 'Reference', filter: { type: 'text', value: (r) => r.ref, placeholder: 'e.g. ORD-10489' }, render: (r) => el('span', { className: 'u-muted', text: r.ref }) },
      { label: 'Reason', filter: { type: 'text', value: (r) => r.reason, placeholder: 'Any words' }, render: (r) => el('span', { className: 'u-muted', text: r.reason || '—' }) },
      { label: 'Status', filter: { type: 'options', value: (r) => r.status }, render: (r) => Portal.badge(r.status) },
      { label: 'Amount', num: true, filter: { type: 'number', value: (r) => r.amount }, render: (r) => amountCell(r.amount, r.currency) },
      { label: 'Created', num: true, filter: { type: 'date', value: (r) => r.created }, render: (r) => el('span', { className: 'u-muted', text: fmt.dateTime(r.created) }) },
    ],
  });

  function matches(r, { ignoreStatus = false } = {}) {
    const q = filters.q.trim().toLowerCase();
    return (!q || [r.id, r.paymentId, r.ref, r.referenceId || ''].some((v) => v.toLowerCase().includes(q)))
      && (ignoreStatus || inGroup(r, filters.status));
  }

  function apply() {
    const base = refunds.filter((r) => matches(r, { ignoreStatus: true }));
    document.querySelectorAll('[data-count]').forEach((node) => {
      const status = node.dataset.count;
      node.textContent = fmt.count(base.filter((r) => inGroup(r, status)).length);
    });
    table.setRows(base.filter((r) => inGroup(r, filters.status)));
    $('[data-clear]').hidden = !(filters.q || filters.status !== 'all');
    renderKpis();
  }

  function syncControls() {
    $('[data-filter="q"]').value = filters.q;
    $('[data-filter="status"]').portalSelect?.(filters.status);
  }

  function clearFilters() {
    Object.assign(filters, { q: '', status: 'all' });
    syncControls();
    apply();
  }

  let searchTimer;
  $('[data-filter="q"]').addEventListener('input', (event) => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => { filters.q = event.target.value; apply(); }, 150);
  });
  $('[data-filter="status"]').addEventListener('segmented:change', (event) => { filters.status = event.detail.value; apply(); });
  $('[data-clear]').addEventListener('click', clearFilters);

  $('[data-export]').addEventListener('click', () => {
    Portal.downloadCsv('refunds.csv', [
      { label: 'refund_request_id', value: (r) => r.id }, { label: 'payment_request_id', value: (r) => r.paymentId },
      { label: 'payment_reference_id', value: (r) => r.ref }, { label: 'refund_reference_id', value: (r) => r.referenceId || '' },
      { label: 'status', value: (r) => r.status.toUpperCase() },
      { label: 'amount', value: (r) => r.amount }, { label: 'currency', value: (r) => r.currency },
      { label: 'reason', value: (r) => r.reason }, { label: 'created_at', value: (r) => r.created },
    ], table.rows);
  });

  Portal.lazy.register('refunds', {
    fetch: () => Portal.request(refunds),
    render: () => { syncControls(); apply(); },
  });

  /* Refund detail drawer ------------------------------------------------------------ */
  function timelineSteps(r) {
    const steps = [
      { title: 'Refund requested', desc: `${r.reason ? `${r.reason} · ` : ''}by ${r.requestedBy}`, time: r.created, tone: '' },
      { title: `Sent to ${r.route}`, desc: `POST /payments/${r.paymentId}/refunds`, time: r.created, tone: '' },
    ];
    if (r.status === 'refunded') steps.push({ title: 'Refunded', desc: `${money(r.amount, r.currency)} returned to the original ${r.method === 'FIAT_CARD' ? 'card' : 'wallet'}`, time: r.completedAt, tone: 'success' });
    if (r.status === 'failed') steps.push({ title: 'Refund failed', desc: `${r.route} declined the refund. The amount can be refunded again.`, time: r.completedAt, tone: 'danger' });
    if (r.status === 'cancelled') steps.push({ title: 'Refund cancelled', desc: 'Withdrawn rather than declined. The amount can be refunded again.', time: r.completedAt, tone: '' });
    if (r.status === 'error') steps.push({ title: 'Refund error', desc: 'The provider sent an answer we could not act on. The amount stays held until support resolves it.', time: r.completedAt, tone: 'danger' });
    if (r.status === 'pending') steps.push({ title: 'Waiting for provider', desc: r.method === 'FIAT_CARD' ? 'Card refunds usually take 5–10 business days' : 'Crypto refunds usually settle within an hour', tone: 'warning', upcoming: true });
    return steps;
  }

  function timeline(steps) {
    return el('ol', { className: 'timeline' }, steps.map((s) => el('li', { className: ['timeline__item', s.tone && `timeline__item--${s.tone}`, s.upcoming && 'timeline__item--upcoming'].filter(Boolean).join(' ') }, [
      el('span', { className: 'timeline__dot', attrs: { 'aria-hidden': 'true' } }),
      el('span', {}, [el('p', { className: 'timeline__title', text: s.title }), el('p', { className: 'timeline__desc', text: s.desc })]),
      s.time ? el('time', { className: 'timeline__time', text: fmt.dateTime(s.time), attrs: { datetime: s.time } }) : el('span', { className: 'timeline__time', text: 'Pending' }),
    ])));
  }

  function detailBody(r) {
    return [
      el('div', { className: 'amount-hero' }, [
        el('span', { className: 'amount-hero__value', text: fmt.money(r.amount) }),
        el('span', { className: 'amount-hero__currency', text: r.currency }),
        Portal.badge(r.status),
      ]),
      r.status === 'error' ? el('div', { className: 'note note--danger' }, [iconEl('x-circle'), el('span', { text: 'This refund needs a person: it is neither settled nor released. Ask support with the refund request ID.' })]) : null,
      section('Timeline', [timeline(timelineSteps(r))]),
      section('Details', [kv([
        ['Refund request ID', Portal.copyable(r.id)],
        ['Credit note / reference', r.referenceId ? Portal.copyable(r.referenceId, { mono: false }) : el('span', { className: 'u-muted', text: 'None' })],
        ['Payment', paymentLink(r.paymentId)],
        ['Payment reference', Portal.copyable(r.ref, { mono: false })],
        ['Refund offering', el('span', { className: 'chip chip--mono', text: r.offeringId })],
        ['Route', `${r.route} · ${Portal.data.methodLabels[r.method]}`],
        ['Reason', r.reason || el('span', { className: 'u-muted', text: 'Not given' })],
        ['Requested by', r.requestedBy],
        ['Created', fmt.dateTime(r.created)],
        r.completedAt ? ['Completed', fmt.dateTime(r.completedAt)] : null,
      ])]),
      section('Amounts', [kv(amountRows(r))]),
    ];
  }

  function amountRows(r) {
    const p = payments.find((x) => x.id === r.paymentId);
    const s = p ? summary(p) : null;
    return [
      ['Paid amount', money(r.paidAmount, r.currency)],
      ['This refund', money(r.amount, r.currency)],
      s ? ['Refunded on the payment', money(s.refundedAmount, r.currency)] : null,
      s ? ['Pending on the payment', money(s.refundPendingAmount, r.currency)] : null,
      s ? ['Still refundable', money(s.refundableAmount, r.currency)] : null,
    ];
  }

  function openRefund(r) {
    Portal.drawer.open({
      title: `Refund ${r.ref}`,
      subtitle: `${r.route} · ${fmt.dateTime(r.created)}`,
      body: detailBody(r),
      footer: [
        btn('Close', { attrs: { 'data-dialog-close': '' } }),
        el('a', { className: 'btn', attrs: { href: paymentHref(r.paymentId) } }, ['Open payment', iconEl('arrow-right')]),
      ],
    });
  }

  /* Refund a payment: step 1, pick a PAID or PARTIALLY_REFUNDED payment with something left to refund ------ */
  function refundable(q) {
    const query = q.trim().toLowerCase();
    return payments.filter((p) => Number(refundableOf(p)) > 0
      && (!query || p.id.toLowerCase().includes(query) || p.ref.toLowerCase().includes(query)));
  }

  function pickStep(flow) {
    const search = el('input', { className: 'input', attrs: { id: 'rf-search', type: 'search', maxlength: '80', autocomplete: 'off', placeholder: 'req_77b0d415aa or ORD-10492', value: flow.query } });
    const results = el('div', { attrs: { role: 'radiogroup', 'aria-label': 'Refundable payments' } });
    const count = el('p', { className: 'field__help', attrs: { 'aria-live': 'polite' } });

    function renderResults() {
      const found = refundable(search.value);
      flow.query = search.value;
      count.textContent = found.length > MAX_RESULTS
        ? `Showing ${MAX_RESULTS} of ${fmt.count(found.length)} refundable payments. Refine the search to see others.`
        : `${fmt.count(found.length)} ${found.length === 1 ? 'payment' : 'payments'} can be refunded.`;
      if (!found.length) {
        results.replaceChildren(el('div', { className: 'empty' }, [
          el('span', { className: 'empty__icon' }, [iconEl('search')]),
          el('p', { className: 'empty__title', text: 'No refundable payment matches' }),
          el('p', { className: 'empty__text', text: 'Paid or partially refunded payments whose product offers refunds, with an amount still refundable.' }),
        ]));
        return;
      }
      results.replaceChildren(el('div', { className: 'pick-list' }, found.slice(0, MAX_RESULTS).map((p) => el('label', { className: 'pick' }, [
        el('input', { attrs: { type: 'radio', name: 'rf-payment', value: p.id, checked: flow.payment === p }, on: { change: () => { Object.assign(flow, { payment: p, type: 'full', amount: '' }); Portal.fieldError(search, ''); } } }),
        el('span', { className: 'pick__dot', attrs: { 'aria-hidden': 'true' } }),
        el('span', { className: 'pick__main' }, [
          el('span', { className: 'u-mono', text: p.id }),
          el('span', { className: 'pick__sub', text: `${p.ref} · ${p.status === 'partially_refunded' ? 'Partially refunded' : 'Paid'} ${fmt.money(p.amount)} · ${fmt.dateTime(p.created)}` }),
        ]),
        el('span', { className: 'pick__amount' }, [amountCell(refundableOf(p), p.currency), el('span', { className: 'cell-sub', text: 'refundable' })]),
      ]))));
    }

    let timer;
    search.addEventListener('input', () => { window.clearTimeout(timer); timer = window.setTimeout(renderResults, 150); });
    renderResults();

    return {
      nodes: [
        el('div', { className: 'field' }, [el('label', { className: 'field__label', text: 'Find a payment', attrs: { for: 'rf-search' } }), search, count]),
        results,
      ],
      validate: () => {
        const ok = Portal.fieldError(search, flow.payment ? '' : 'Choose the payment to refund.');
        if (!ok) search.focus();
        return ok;
      },
    };
  }

  /* Step 2: amount, reason and credit note --------------------------------------------------- */
  function amountStep(flow) {
    const p = flow.payment;
    const max = refundableOf(p);
    const amount = el('input', { className: 'input u-num', attrs: { id: 'rf-amount', inputmode: 'decimal', autocomplete: 'off', maxlength: '12', value: flow.amount || max, placeholder: max, disabled: flow.type !== 'partial' } });
    const reason = el('input', { className: 'input', attrs: { id: 'rf-reason', maxlength: '200', autocomplete: 'off', placeholder: 'Customer returned the item', value: flow.reason } });
    const credit = el('input', { className: 'input', attrs: { id: 'rf-credit', maxlength: '64', autocomplete: 'off', placeholder: 'CN-2026-0031', value: flow.referenceId } });
    const type = el('div', { className: 'radio-cards radio-cards--2', attrs: { role: 'radiogroup', 'aria-label': 'Refund type' } }, [['full', 'Everything refundable', money(max, p.currency)], ['partial', 'Part of it', 'Choose an amount']].map(([v, t, d]) => el('label', { className: 'radio-card' }, [
      el('input', { attrs: { type: 'radio', name: 'rf-type', value: v, checked: v === flow.type } }),
      el('span', { className: 'radio-card__body' }, [el('span', { className: 'radio-card__title', text: t }), el('span', { className: 'radio-card__desc', text: d })]),
      el('span', { className: 'radio-card__dot', attrs: { 'aria-hidden': 'true' } }),
    ])));
    type.addEventListener('change', (event) => {
      flow.type = event.target.value;
      amount.disabled = flow.type === 'full';
      Portal.fieldError(amount, '');
      if (amount.disabled) amount.value = max; else { amount.value = ''; amount.focus(); }
    });
    reason.addEventListener('input', () => { flow.reason = reason.value; });
    credit.addEventListener('input', () => { flow.referenceId = credit.value; });
    const s = summary(p);

    return {
      nodes: [
        kv([
          ['Payment', Portal.copyable(p.id, { label: 'Copy request ID' })], ['Reference', p.ref], ['Paid', `${money(p.amount, p.currency)} via ${p.route}`],
          ['Already refunded', money(s.refundedAmount, p.currency)], ['Refunds pending', money(s.refundPendingAmount, p.currency)], ['Refundable now', el('b', { text: money(max, p.currency) })],
        ]),
        type,
        el('div', { className: 'form-grid form-grid--2' }, [
          el('div', { className: 'field' }, [el('label', { className: 'field__label', text: `Amount (${p.currency})`, attrs: { for: 'rf-amount' } }), amount]),
          el('div', { className: 'field' }, [el('label', { className: 'field__label', text: 'Credit note / reference (optional)', attrs: { for: 'rf-credit' } }), credit]),
          el('div', { className: 'field span-2' }, [el('label', { className: 'field__label', text: 'Reason (optional)', attrs: { for: 'rf-reason' } }), reason, el('p', { className: 'field__help', text: `Free text, passed to ${p.route} as refundReason.` })]),
        ]),
        el('div', { className: 'note' }, [iconEl('info'), el('span', { text: `The refund goes back to the original ${p.method === 'FIAT_CARD' ? 'card' : 'wallet'} through ${p.route}. It starts as Pending; the payment's status changes only once the refund completes.` })]),
      ],
      validate: () => {
        const value = amount.value.trim();
        const valid = AMOUNT_PATTERN.test(value) && Number(value) > 0 && Number(value) <= Number(max);
        if (!Portal.fieldError(amount, valid ? '' : `Enter an amount between 0.01 and ${max}, the amount still refundable.`)) { amount.focus(); return false; }
        flow.amount = Number(value).toFixed(2);
        flow.reason = reason.value.trim();
        flow.referenceId = credit.value.trim();
        return true;
      },
    };
  }

  /* Step 3: confirm ----------------------------------------------------------------------- */
  function confirmStep(flow) {
    const p = flow.payment;
    const full = Number(flow.amount) === Number(p.amount);
    const body = { offeringId: p.related.REFUND, requestId: flow.requestId, ...(flow.referenceId ? { referenceId: flow.referenceId } : {}), amount: flow.amount, ...(flow.reason ? { providerParams: { refundReason: flow.reason } } : {}) };
    return {
      nodes: [
        el('div', { className: 'amount-hero' }, [
          el('span', { className: 'amount-hero__value', text: fmt.money(flow.amount) }),
          el('span', { className: 'amount-hero__currency', text: p.currency }),
        ]),
        kv([
          ['Payment', Portal.copyable(p.id, { label: 'Copy request ID' })],
          ['Reference', p.ref],
          ['Refund request ID', Portal.copyable(flow.requestId, { label: 'Copy refund request ID' })],
          ['Type', full ? 'Full refund' : `Partial refund of ${money(p.amount, p.currency)}`],
          ['Credit note', flow.referenceId || 'None'],
          ['Reason', flow.reason || 'Not given'],
          ['Returns to', `Original ${p.method === 'FIAT_CARD' ? 'card' : 'wallet'} via ${p.route}`],
        ]),
        Portal.codePanel(`POST /payments/${p.id}/refunds`, body),
        el('p', { className: 't-meta', text: isLive()
          ? 'Live mode: this returns real money. You cannot cancel a refund once it is sent.'
          : 'Test mode: no money moves. The refund follows the same steps as in Live.' }),
      ],
      validate: () => true,
    };
  }

  function createRefund(flow) {
    return Portal.data.addRefund(flow.payment, { requestId: flow.requestId, referenceId: flow.referenceId, amount: flow.amount, reason: flow.reason, requestedBy: ME });
  }

  const STEPS = [
    { title: 'Choose a payment', build: pickStep, next: 'Continue' },
    { title: 'Amount, reason and credit note', build: amountStep, next: 'Review refund' },
    { title: 'Confirm refund', build: confirmStep, next: 'Send refund' },
  ];

  function openNewRefund() {
    const flow = { query: '', payment: null, type: 'full', amount: '', reason: '', referenceId: '', requestId: Portal.data.newRefundRequestId() };
    const drawer = Portal.drawer.open({ title: 'Refund a payment' });
    const stepLabel = el('p', { className: 'steps' });
    drawer.el.querySelector('.drawer__titles').appendChild(stepLabel);

    function show(index) {
      const step = STEPS[index];
      const view = step.build(flow);
      stepLabel.textContent = `Step ${index + 1} of ${STEPS.length} · ${step.title}`;
      drawer.setBody(view.nodes);
      drawer.setFooter([
        index ? btn('Back', { onClick: () => show(index - 1) }) : btn('Cancel', { attrs: { 'data-dialog-close': '' } }),
        btn(step.next, { variant: 'primary', iconName: index === STEPS.length - 1 ? 'refund' : null, onClick: () => {
          if (!view.validate()) return;
          if (index < STEPS.length - 1) { show(index + 1); return; }
          const r = createRefund(flow);
          drawer.close();
          clearFilters();
          Portal.toast(`Refund of ${money(r.amount, r.currency)} sent to ${r.route}. It is pending.`);
        } }),
      ]);
    }
    show(0);
  }

  $('[data-new-refund]').addEventListener('click', openNewRefund);

  /* Search palette entries + deep links -------------------------------------------- */
  Portal.searchIndex = [
    { label: 'Refund a payment', hint: 'Start a refund on a paid or partially refunded payment', run: openNewRefund },
    ...refunds.slice(0, 30).map((r) => ({ label: r.id, hint: `${r.ref} · ${r.amount} ${r.currency}`, run: () => openRefund(r) })),
  ];
  const deepLink = params.get('refund');
  if (deepLink) {
    const target = refunds.find((r) => r.id === deepLink);
    if (target) window.setTimeout(() => openRefund(target), 400);
  }
})();
