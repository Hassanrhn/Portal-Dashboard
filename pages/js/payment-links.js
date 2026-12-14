/*
 * Payment links (round 12): make a link for one customer without any integration.
 *   - New link form: title, currency, description, amount (I set it / the customer types it, with optional
 *     min and max), way of paying (GET /dashboard/widget/payment-link-methods?currency=).
 *   - Your links: stats ("n paid of m opened", paidTotal), status, Copy link, Sessions (expands a table of
 *     every checkout opened through the link), Disable / Enable.
 * Replace with POST /dashboard/widget/payment-links, GET /dashboard/widget/payment-links,
 * GET /dashboard/widget/payment-links/{id}/sessions and PATCH /dashboard/widget/payment-links/{id}
 * { status: ACTIVE | DISABLED }. Links never expire.
 */
(function () {
  'use strict';

  const Portal = window.Portal;
  const { el, btn, iconEl, fmt } = Portal;
  const links = Portal.data.paymentLinks;
  const methodsFor = Portal.data.paymentLinkMethods;
  const describeAmount = Portal.data.paymentLinkAmount;
  const $ = (s, scope = document) => scope.querySelector(s);
  const form = $('[data-link-form]');
  const list = $('[data-links]');
  const AMOUNT = /^\d{1,9}(\.\d{1,2})?$/;
  const filter = { status: 'active' };
  const open = new Set(); // ids of links with the payments table expanded

  /* Form --------------------------------------------------------------------------------- */
  const way = $('[data-way]');
  const amount = $('#pl-amount');
  const currency = $('#pl-currency');
  const minAmount = $('#pl-min');
  const maxAmount = $('#pl-max');
  const make = $('[data-make]');
  let methods = { enabled: true, methods: [] };

  /* Ways of paying come from the API per currency; enabled:false when checkout is off for it. */
  function syncWays() {
    methods = methodsFor(currency.value);
    const previous = way.value;
    way.replaceChildren(...(methods.enabled
      ? methods.methods.map((m) => el('option', { text: m.label, attrs: { value: m.id } }))
      : [el('option', { text: 'Checkout is off for this currency', attrs: { value: '' } })]));
    way.value = methods.methods.some((m) => m.id === previous) ? previous : (methods.methods[0] ? methods.methods[0].id : '');
    way.disabled = !methods.enabled;
    make.disabled = !methods.enabled;
    Portal.fieldError(currency, methods.enabled ? '' : `Checkout is off for ${currency.value} on your account. Pick another currency.`);
    way.dispatchEvent(new Event('portal:sync'));
  }
  const chosenMethod = () => methods.methods.find((m) => m.id === way.value);

  function syncAmount() {
    const fixed = form.elements.amountMode.value === 'fixed';
    amount.disabled = !fixed;
    amount.placeholder = fixed ? '25.00' : 'The customer types it';
    if (!fixed) { amount.value = ''; Portal.fieldError(amount, ''); }
    $('[data-minmax]').hidden = fixed;
    if (fixed) { minAmount.value = ''; maxAmount.value = ''; Portal.fieldError(minAmount, ''); Portal.fieldError(maxAmount, ''); }
    $('#pl-amount-help').textContent = fixed ? 'The customer pays exactly this.' : 'The customer types an amount on the checkout, within the limits below if you set them.';
  }

  currency.addEventListener('change', syncWays);
  form.addEventListener('change', (e) => { if (e.target.name === 'amountMode') syncAmount(); });

  function randomHex(n) {
    const bytes = crypto.getRandomValues(new Uint8Array(Math.ceil(n / 2)));
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').slice(0, n);
  }

  async function submit(event) {
    event.preventDefault();
    const title = $('#pl-title');
    const fixed = form.elements.amountMode.value === 'fixed';
    const m = chosenMethod();
    const min = m && m.min ? Number(m.min) : 0;
    const optional = (input) => { const v = input.value.trim(); return !v || (AMOUNT.test(v) && Number(v) > 0); };
    let amountError = '';
    if (fixed && !(AMOUNT.test(amount.value.trim()) && Number(amount.value) > 0)) amountError = 'Enter an amount like 25.00.';
    else if (fixed && Number(amount.value) < min) amountError = `${m.label} needs at least ${m.min} ${currency.value}.`;
    const minV = minAmount.value.trim();
    const maxV = maxAmount.value.trim();
    const ok = [
      Portal.fieldError(title, title.value.trim() ? '' : 'Give the link a title the customer will see.'),
      Portal.fieldError(amount, amountError),
      Portal.fieldError(minAmount, fixed || optional(minAmount) ? (!fixed && minV && Number(minV) < min ? `${m.label} needs at least ${m.min} ${currency.value}.` : '') : 'Enter an amount like 10.00, or leave it empty.'),
      Portal.fieldError(maxAmount, fixed || optional(maxAmount) ? (!fixed && minV && maxV && Number(maxV) < Number(minV) ? 'The maximum must be at least the minimum.' : '') : 'Enter an amount like 500.00, or leave it empty.'),
      methods.enabled,
    ].every(Boolean);
    if (!ok) { form.querySelector('[aria-invalid="true"]')?.focus(); return; }
    make.setAttribute('aria-busy', 'true');
    const id = randomHex(10);
    const link = await Portal.request({
      id: `plk_${id}`, title: title.value.trim(), description: $('#pl-desc').value.trim() || null,
      amount: fixed ? Number(amount.value).toFixed(2) : null, currency: currency.value, customerSetsAmount: !fixed,
      minAmount: !fixed && minV ? Number(minV).toFixed(2) : null, maxAmount: !fixed && maxV ? Number(maxV).toFixed(2) : null,
      method: { id: m.id, label: m.label }, status: 'active', createdAt: new Date().toISOString(), disabledAt: null,
      url: `https://pay-api.the-block.com/l/${id}${randomHex(22)}.${randomHex(32)}`, uses: 0, stats: { opened: 0, paid: 0, paidTotal: '0.00' }, sessions: [],
    });
    make.removeAttribute('aria-busy');
    links.unshift(link);
    form.reset();
    syncWays();
    syncAmount();
    filter.status = 'active';
    $('[data-filter="status"] [data-value="active"]').click();
    render();
    list.querySelector(`[data-link="${link.id}"]`)?.classList.add('is-new');
    readyDialog(link);
    make.disabled = false;
  }

  /** "Your link is ready" (v2): every row has its own copy button; Copy all and Done in the footer. */
  function readyDialog(link) {
    const rows = [['Title', link.title], ['Amount', describeAmount(link)], ['Link', link.url, true]];
    const titleId = 'pl-ready-title';
    const done = btn('Done', { variant: 'primary', attrs: { 'data-dialog-close': '' } });
    const copyAll = btn('Copy all', { iconName: 'copy', onClick: async () => {
      await Portal.copyText(rows.map(([k, v]) => `${k}: ${v}`).join('\n'));
      Portal.toast('Title, amount and link copied');
    } });
    const dialog = el('dialog', { className: 'dialog', attrs: { 'aria-labelledby': titleId } }, [
      el('div', { className: 'dialog__head' }, [el('h2', { className: 'dialog__title', text: 'Your link is ready', attrs: { id: titleId } })]),
      el('div', { className: 'dialog__body' }, [
        el('p', { text: 'Send it to your customer. It never expires; disable it when you are done.' }),
        el('dl', { className: 'pl-ready' }, rows.map(([k, v, mono]) => el('div', { className: 'pl-ready__row' }, [
          el('dt', { text: k }),
          el('dd', { className: mono ? 'u-mono' : '', text: v, attrs: { title: v } }),
          el('button', { className: 'copy__btn', attrs: { type: 'button', 'data-copy': v, 'aria-label': `Copy ${k.toLowerCase()}` } }, [iconEl('copy', 'icon-copy'), iconEl('check', 'icon-check')]),
        ]))),
      ]),
      el('div', { className: 'dialog__foot' }, [copyAll, done]),
    ]);
    dialog.addEventListener('close', () => dialog.remove());
    document.body.appendChild(dialog);
    Portal.dialog.open(dialog);
    done.focus();
  }
  form.addEventListener('submit', submit);

  /* List --------------------------------------------------------------------------------- */
  function paymentsTable(link) {
    if (!link.sessions.length) return el('div', { className: 'empty pl-empty' }, [el('p', { className: 't-meta', text: 'Nobody has opened this link yet. Checkouts show here as soon as a customer opens it.' })]);
    return el('div', { className: 'table-wrap' }, [el('table', { className: 'table' }, [
      el('caption', { className: 'u-sr-only', text: `Checkouts opened through ${link.title}` }),
      el('thead', {}, [el('tr', {}, ['Opened', 'Reference', 'Customer', 'Amount', 'Status', ''].map((h, i) => el('th', { className: i === 3 ? 'is-num' : '', text: h, attrs: { scope: 'col' } })))]),
      el('tbody', {}, link.sessions.map((p) => el('tr', {}, [
        el('td', { className: 'u-muted', text: fmt.dateTime(p.createdAt) }),
        el('td', {}, [el('span', { className: 'u-mono', text: p.referenceId })]),
        el('td', {}, [p.customer.email, p.customer.name ? el('span', { className: 'cell-sub', text: p.customer.name }) : null]),
        el('td', { className: 'is-num u-num', text: `${fmt.money(p.amount)} ${p.currency}` }),
        el('td', {}, [Portal.badge(p.status, p.status === 'paid_late' ? 'Paid late' : undefined)]),
        el('td', { className: 'cell-actions' }, [p.paymentRequestId
          ? el('a', { className: 'btn btn--ghost btn--sm', attrs: { href: `transactions.html?q=${encodeURIComponent(p.paymentRequestId)}&range=0&open=${encodeURIComponent(p.paymentRequestId)}`, 'aria-label': `Open transaction ${p.paymentRequestId}` } }, ['Transaction', iconEl('arrow-right')])
          : null]),
      ]))),
    ])]);
  }

  async function toggleStatus(link) {
    if (link.status === 'active') {
      const yes = await Portal.confirm({
        title: `Disable "${link.title}"?`,
        message: 'Customers who open the link see that it is no longer available. Checkouts already open can still be paid. You can enable it again at any time.',
        confirmLabel: 'Disable', tone: 'danger',
      });
      if (!yes) return;
    }
    // PATCH /dashboard/widget/payment-links/{id} { status: 'ACTIVE' | 'DISABLED' }
    await Portal.request(null, { delay: 300 });
    link.status = link.status === 'active' ? 'disabled' : 'active';
    link.disabledAt = link.status === 'disabled' ? new Date().toISOString() : null;
    Portal.toast(link.status === 'active' ? `"${link.title}" is enabled again` : `"${link.title}" is disabled`, { icon: link.status === 'active' ? 'check-circle' : 'power' });
    render();
  }

  function row(link) {
    const u = link.stats;
    const expanded = open.has(link.id);
    const panelId = `pl-pay-${link.id}`;
    const toggle = btn(expanded ? 'Hide sessions' : 'Sessions', { size: 'sm', iconName: expanded ? 'chevron-down' : 'chevron-right', attrs: { 'aria-expanded': String(expanded), 'aria-controls': panelId } });
    toggle.addEventListener('click', () => { if (expanded) open.delete(link.id); else open.add(link.id); render(); list.querySelector(`[data-link="${link.id}"] [aria-controls]`)?.focus(); });
    const copy = btn('Copy link', { size: 'sm', iconName: 'copy', attrs: { 'data-copy': link.url, 'aria-label': `Copy link for ${link.title}` } });
    const power = btn(link.status === 'active' ? 'Disable' : 'Enable', { size: 'sm', variant: link.status === 'active' ? 'ghost' : undefined, iconName: 'power', onClick: () => toggleStatus(link) });
    return el('li', { className: `pl-link${link.status === 'disabled' ? ' is-off' : ''}`, attrs: { 'data-link': link.id } }, [
      el('div', { className: 'pl-link__main' }, [
        el('div', { className: 'pl-link__who' }, [
          el('p', { className: 'pl-link__title', text: link.title }),
          el('p', { className: 't-meta', text: `${describeAmount(link)} · ${link.method.label}` }),
        ]),
        el('div', { className: 'pl-link__usage' }, [
          el('p', {}, [el('b', { text: String(u.paid) }), ` paid of ${u.opened} opened`]),
          el('p', { className: 't-meta u-num', text: `${fmt.money(u.paidTotal)} ${link.currency} received` }),
        ]),
        Portal.badge(link.status, link.status === 'active' ? 'Active' : 'Disabled'),
        el('div', { className: 'pl-link__actions' }, [copy, toggle, power]),
      ]),
      expanded ? el('div', { className: 'pl-link__payments', attrs: { id: panelId } }, [paymentsTable(link)]) : null,
    ]);
  }

  function render() {
    const counts = { active: links.filter((l) => l.status === 'active').length, disabled: links.filter((l) => l.status === 'disabled').length, all: links.length };
    document.querySelectorAll('[data-count]').forEach((n) => { n.textContent = fmt.count(counts[n.dataset.count]); });
    const shown = links.filter((l) => filter.status === 'all' || l.status === filter.status);
    list.replaceChildren(...(shown.length ? shown.map(row) : [el('li', { className: 'empty pl-empty' }, [
      el('span', { className: 'empty__icon' }, [iconEl('link')]),
      el('p', { className: 'empty__title', text: filter.status === 'disabled' ? 'No disabled links' : 'No links yet' }),
      el('p', { className: 'empty__text', text: filter.status === 'disabled' ? 'Links you disable show here.' : 'Make your first link above. It takes a title and an amount.' }),
    ])]));
  }

  $('[data-filter="status"]').addEventListener('segmented:change', (e) => { filter.status = e.detail.value; render(); });

  Portal.lazy.register('links', {
    fetch: () => Portal.request(links),
    render: () => render(),
  });

  syncWays();
  syncAmount();
})();
