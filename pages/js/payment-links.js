/*
 * Payment links (round 12): make a link for one customer without any integration.
 *   - New link form: title, currency, description, amount (I set it / the customer types it), way of paying.
 *   - Your links: usage ("n paid of m opened", amount received), status, Copy link, Payments (expands a
 *     table of every checkout opened through the link), Switch off / Switch on.
 * Replace with POST /payment-links, GET /payment-links, GET /payment-links/{id}/payments,
 * POST /payment-links/{id}/deactivate and /activate. Links never expire.
 */
(function () {
  'use strict';

  const Portal = window.Portal;
  const { el, btn, iconEl, fmt } = Portal;
  const links = Portal.data.paymentLinks;
  const WAYS = Portal.data.paymentLinkWays;
  const usage = Portal.data.paymentLinkUsage;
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

  /* Ways of paying offered depend on the currency (card options only for USD). */
  function syncWays() {
    const cur = currency.value;
    const allowed = ['choose', ...(cur === 'USD' || cur === 'AED' ? ['card'] : []), ...(cur === 'USD' ? ['card_usdc'] : []), ...(cur === 'USDT' || cur === 'USDC' ? ['forumpay'] : []), 'bank'];
    const previous = way.value;
    way.replaceChildren(...allowed.map((id) => el('option', { text: WAYS[id].label, attrs: { value: id } })));
    way.value = allowed.includes(previous) ? previous : 'choose';
    way.dispatchEvent(new Event('portal:sync'));
  }

  function syncAmount() {
    const fixed = form.elements.amountMode.value === 'fixed';
    amount.disabled = !fixed;
    amount.placeholder = fixed ? '25.00' : 'The customer types it';
    if (!fixed) { amount.value = ''; Portal.fieldError(amount, ''); }
    $('#pl-amount-help').textContent = fixed ? 'The customer pays exactly this.' : 'The customer types any amount on the checkout.';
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
    const ok = [
      Portal.fieldError(title, title.value.trim() ? '' : 'Give the link a title the customer will see.'),
      Portal.fieldError(amount, !fixed || AMOUNT.test(amount.value.trim()) && Number(amount.value) > 0 ? '' : 'Enter an amount like 25.00.'),
    ].every(Boolean);
    if (!ok) { form.querySelector('[aria-invalid="true"]').focus(); return; }
    const make = $('[data-make]');
    make.setAttribute('aria-busy', 'true');
    const id = randomHex(10);
    const link = await Portal.request({
      id: `plk_${id}`, title: title.value.trim(), description: $('#pl-desc').value.trim(),
      amount: fixed ? Number(amount.value).toFixed(2) : null, currency: currency.value, amountMode: fixed ? 'fixed' : 'customer', way: way.value,
      status: 'active', created: new Date().toISOString(), url: `https://pay-api.the-block.com/l/${id}${randomHex(22)}.${randomHex(32)}`, payments: [],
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
        el('p', { text: 'Send it to your customer. It never expires; switch it off when you are done.' }),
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
  const describeAmount = (l) => (l.amountMode === 'fixed' ? `${fmt.money(l.amount)} ${l.currency}` : `Customer types it (${l.currency})`);

  function paymentsTable(link) {
    if (!link.payments.length) return el('div', { className: 'empty pl-empty' }, [el('p', { className: 't-meta', text: 'Nobody has opened this link yet. Payments show here as soon as a customer opens it.' })]);
    return el('div', { className: 'table-wrap' }, [el('table', { className: 'table' }, [
      el('caption', { className: 'u-sr-only', text: `Payments through ${link.title}` }),
      el('thead', {}, [el('tr', {}, ['Opened', 'Reference', 'Customer', 'Amount', 'Status', ''].map((h, i) => el('th', { className: i === 3 ? 'is-num' : '', text: h, attrs: { scope: 'col' } })))]),
      el('tbody', {}, link.payments.map((p) => el('tr', {}, [
        el('td', { className: 'u-muted', text: fmt.dateTime(p.opened) }),
        el('td', {}, [el('span', { className: 'u-mono', text: p.reference })]),
        el('td', {}, [p.customer, p.name ? el('span', { className: 'cell-sub', text: p.name }) : null]),
        el('td', { className: 'is-num u-num', text: `${fmt.money(p.amount)} ${p.currency}` }),
        el('td', {}, [Portal.badge(p.status)]),
        el('td', { className: 'cell-actions' }, [p.requestId
          ? el('a', { className: 'btn btn--ghost btn--sm', attrs: { href: `transactions.html?q=${encodeURIComponent(p.requestId)}&range=0&open=${encodeURIComponent(p.requestId)}`, 'aria-label': `Open transaction ${p.requestId}` } }, ['Transaction', iconEl('arrow-right')])
          : null]),
      ]))),
    ])]);
  }

  async function toggleStatus(link) {
    if (link.status === 'active') {
      const yes = await Portal.confirm({
        title: `Switch off "${link.title}"?`,
        message: 'Customers who open the link see that it is no longer available. Checkouts already open can still be paid. You can switch it back on at any time.',
        confirmLabel: 'Switch off', tone: 'danger',
      });
      if (!yes) return;
    }
    await Portal.request(null, { delay: 300 });
    link.status = link.status === 'active' ? 'off' : 'active';
    Portal.toast(link.status === 'active' ? `"${link.title}" is on again` : `"${link.title}" is switched off`, { icon: link.status === 'active' ? 'check-circle' : 'power' });
    render();
  }

  function row(link) {
    const u = usage(link);
    const expanded = open.has(link.id);
    const panelId = `pl-pay-${link.id}`;
    const toggle = btn(expanded ? 'Hide payments' : 'Payments', { size: 'sm', iconName: expanded ? 'chevron-down' : 'chevron-right', attrs: { 'aria-expanded': String(expanded), 'aria-controls': panelId } });
    toggle.addEventListener('click', () => { if (expanded) open.delete(link.id); else open.add(link.id); render(); list.querySelector(`[data-link="${link.id}"] [aria-controls]`)?.focus(); });
    const copy = btn('Copy link', { size: 'sm', iconName: 'copy', attrs: { 'data-copy': link.url, 'aria-label': `Copy link for ${link.title}` } });
    const power = btn(link.status === 'active' ? 'Switch off' : 'Switch on', { size: 'sm', variant: link.status === 'active' ? 'ghost' : undefined, iconName: 'power', onClick: () => toggleStatus(link) });
    return el('li', { className: `pl-link${link.status === 'off' ? ' is-off' : ''}`, attrs: { 'data-link': link.id } }, [
      el('div', { className: 'pl-link__main' }, [
        el('div', { className: 'pl-link__who' }, [
          el('p', { className: 'pl-link__title', text: link.title }),
          el('p', { className: 't-meta', text: `${describeAmount(link)} · ${WAYS[link.way].short}` }),
        ]),
        el('div', { className: 'pl-link__usage' }, [
          el('p', {}, [el('b', { text: String(u.paid) }), ` paid of ${u.opened} opened`]),
          el('p', { className: 't-meta u-num', text: `${fmt.money(u.received)} ${link.currency} received` }),
        ]),
        Portal.badge(link.status === 'active' ? 'active' : 'disabled', link.status === 'active' ? 'Active' : 'Switched off'),
        el('div', { className: 'pl-link__actions' }, [copy, toggle, power]),
      ]),
      expanded ? el('div', { className: 'pl-link__payments', attrs: { id: panelId } }, [paymentsTable(link)]) : null,
    ]);
  }

  function render() {
    const counts = { active: links.filter((l) => l.status === 'active').length, off: links.filter((l) => l.status === 'off').length, all: links.length };
    document.querySelectorAll('[data-count]').forEach((n) => { n.textContent = fmt.count(counts[n.dataset.count]); });
    const shown = links.filter((l) => filter.status === 'all' || l.status === filter.status);
    list.replaceChildren(...(shown.length ? shown.map(row) : [el('li', { className: 'empty pl-empty' }, [
      el('span', { className: 'empty__icon' }, [iconEl('link')]),
      el('p', { className: 'empty__title', text: filter.status === 'off' ? 'No switched-off links' : 'No links yet' }),
      el('p', { className: 'empty__text', text: filter.status === 'off' ? 'Links you switch off show here.' : 'Make your first link above. It takes a title and an amount.' }),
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
