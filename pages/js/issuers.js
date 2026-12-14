/*
 * Issuers: one card per card issuer (providerKey AXYS, HYPERCARD, INTERLACE) with connection status, program stats,
 * last webhook and the card events. One API key with the CARDS scope reaches every issuer (all or nothing).
 * Interlace shows its two variants: Merchant of record (INTERLACE, enabled) and Gateway (INTERLACE_GATEWAY, which
 * answers 400 "Card provider "INTERLACE_GATEWAY" is not enabled" for this partner), with what to expect.
 * Actions: Test connection, View cardholders (cardholders.html?issuer=X) and Disconnect (danger confirm).
 * Below, the card webhook events with their delivery health. The issuer list itself is a proposal: the API has no
 * GET /cards/issuers (see docs/API.md 8.8).
 */
(function () {
  'use strict';

  const Portal = window.Portal;
  const { el, btn, iconEl, fmt } = Portal;
  const { NOW, issuers, cardholders, cards, orders, webhooks } = Portal.data.cards;
  const $ = (s, scope = document) => scope.querySelector(s);

  const DAYS_30 = 30 * 86400000;
  const STATUS_LABEL = { connected: 'Connected', disconnected: 'Disconnected' };
  const flavour = new Map();     // issuer name → chosen providerKey (Interlace: INTERLACE or INTERLACE_GATEWAY)

  // Per-issuer UI state that is not part of the issuer record.
  const testResults = new Map(); // name → { ok, time }

  /* Issuer cards ------------------------------------------------------------- */
  function statsFor(issuer) {
    const holders = cardholders.filter((h) => h.issuer === issuer.name);
    return {
      cardholders: holders.length,
      active: cards.filter((c) => c.issuer === issuer.name && c.status === 'active').length,
      orders: orders.filter((o) => o.issuer === issuer.name && NOW - new Date(o.created).getTime() <= DAYS_30).length,
    };
  }

  function stat(label, value) {
    return el('div', { className: 'issuer__stat' }, [
      el('span', { className: 'issuer__stat-label', text: label }),
      el('span', { className: 'issuer__stat-value', text: value === null ? '—' : fmt.count(value) }),
    ]);
  }

  const variantOf = (issuer) => issuer.variants?.find((v) => v.providerKey === (flavour.get(issuer.name) || issuer.variants[0].providerKey));

  function testNote(issuer) {
    const result = testResults.get(issuer.name);
    if (!result || result.ok) return null;
    return el('div', { className: 'note note--danger', attrs: { role: 'alert' } }, [iconEl('x-circle'), el('span', {}, [el('b', { text: 'Connection test failed. ' }), `400 ${result.error}`])]);
  }

  /** Interlace: Merchant of record vs Gateway, and what to expect. */
  function variantsBlock(issuer) {
    const current = variantOf(issuer);
    const toggle = el('div', { className: 'segmented segmented--sm', attrs: { role: 'radiogroup', 'aria-label': `${issuer.name} variant`, 'data-segmented': '' } },
      issuer.variants.map((v) => el('button', { className: 'segmented__option', text: v.label, attrs: { type: 'button', role: 'radio', 'aria-checked': String(v === current), 'data-value': v.providerKey } })));
    toggle.addEventListener('segmented:change', (e) => { flavour.set(issuer.name, e.detail.value); testResults.delete(issuer.name); renderIssuers(); });
    return el('div', { className: 'issuer__meta' }, [
      el('span', { className: 'issuer__meta-label', text: 'Variant' }),
      toggle,
      el('span', { className: 'issuer__variant' }, [el('span', { className: 'u-mono', text: current.providerKey }), Portal.badge(current.enabled ? 'connected' : 'disabled', current.enabled ? 'Enabled' : 'Not enabled for your account')]),
      current.enabled ? null : el('p', { className: 't-meta', text: `Every call with this provider key answers 400: ${current.error}. Ask us to enable it.` }),
      el('div', { className: 'note issuer__note' }, [el('b', { text: 'What to expect with Interlace' }), el('ul', { className: 'issuer__list' }, [
        el('li', { text: 'Paid only in USDT on TRON or BNB Smart Chain (BSC), and priced to the cent.' }),
        el('li', { text: 'Interlace checks the person from an identity document, sent again on every attempt.' }),
        el('li', { text: 'First name, a space and last name may be at most 23 characters together.' }),
        el('li', { text: 'Cards print the cardholder’s own name and have no PIN.' }),
        el('li', { text: current.providerKey === 'INTERLACE_GATEWAY'
          ? 'Gateway: every paid order waits for our team to fund the card account by hand — “Paid — our team is funding the card”.'
          : 'Merchant of record: the decision usually arrives within minutes, and paid orders are carried out by the platform.' }),
      ])]),
    ]);
  }

  function lastWebhook(issuer) {
    if (!issuer.lastWebhook) return 'Never received';
    return `${fmt.relative(issuer.lastWebhook, NOW)} · ${fmt.dateTime(issuer.lastWebhook)}`;
  }

  function issuerCard(issuer) {
    const stats = statsFor(issuer);
    const result = testResults.get(issuer.name);
    const body = el('div', { className: 'card__body issuer__body' }, [
      el('div', { className: 'issuer__stats' }, [
        stat('Cardholders', stats && stats.cardholders),
        stat('Active cards', stats && stats.active),
        stat('30-day orders', stats && stats.orders),
      ]),
      el('div', { className: 'issuer__meta' }, [
        el('span', { className: 'issuer__meta-label', text: 'Currencies' }),
        Portal.chipList(issuer.currencies, { max: 3, title: 'Currencies' }),
        el('span', { className: 't-meta', text: `Products in USD; orders paid in USDT on ${issuer.networks.join(' or ')}.` }),
      ]),
      issuer.variants ? variantsBlock(issuer) : null,
      el('div', { className: 'issuer__meta' }, [
        el('span', { className: 'issuer__meta-label', text: 'Last webhook received' }),
        el('span', { text: lastWebhook(issuer) }),
      ]),
      el('div', { className: 'issuer__meta' }, [
        el('span', { className: 'issuer__meta-label', text: 'Card events' }),
        Portal.chipList(issuer.events, { max: 1, mono: true, title: 'Card events' }),
      ]),
      result?.ok ? el('div', { className: 'note note--success' }, [iconEl('check-circle'), el('span', { text: `Connection OK · checked ${fmt.time(result.time)} UTC` })]) : null,
      testNote(issuer),
      issuer.status === 'disconnected' ? el('div', { className: 'note note--danger' }, [iconEl('power'), el('span', { text: 'Disconnected. Existing cards keep working at the issuer, but Portal no longer receives updates.' })]) : null,
    ]);

    const actions = issuer.status === 'disconnected'
      ? [btn('Reconnect', { variant: 'primary', size: 'sm', iconName: 'link', onClick: (event) => reconnect(issuer, event.currentTarget) })]
      : [
        btn('Test connection', { size: 'sm', iconName: 'zap', onClick: (event) => testConnection(issuer, event.currentTarget) }),
        el('a', { className: 'btn btn--sm', attrs: { href: `cardholders.html?issuer=${encodeURIComponent(issuer.name)}` } }, ['View cardholders', iconEl('arrow-right')]),
      ];

    return el('article', { className: 'card issuer', attrs: { 'aria-labelledby': `issuer-${issuer.name}` } }, [
      el('div', { className: 'card__head' }, [
        el('div', { className: 'table__lead issuer__lead' }, [
          Portal.data.cards.issuerMark(issuer.name, { size: 'lg' }),
          el('div', {}, [
            el('h2', { className: 'card__title', text: issuer.name, attrs: { id: `issuer-${issuer.name}` } }),
            el('p', { className: 'issuer__program', text: `${issuer.program} · ${issuer.providerKey}`, attrs: { title: issuer.program } }),
          ]),
        ]),
        el('div', { className: 'issuer__head-meta' }, [Portal.badge(issuer.status, STATUS_LABEL[issuer.status]), issuerMenu(issuer)]),
      ]),
      body,
      el('div', { className: 'issuer__actions' }, actions),
    ]);
  }

  function issuerMenu(issuer) {
    const items = [
      { label: 'View card orders', icon: 'truck', description: `Orders placed with ${issuer.name}`, onSelect: () => { window.location.href = `card-orders.html?issuer=${encodeURIComponent(issuer.name)}`; } },
    ];
    if (issuer.status !== 'disconnected') items.push('separator', { label: 'Disconnect', icon: 'power', tone: 'danger', description: 'Stop syncing this issuer', onSelect: () => disconnect(issuer) });
    return Portal.menu.button(items, `More actions for ${issuer.name}`);
  }

  function renderIssuers() {
    $('[data-issuers]').replaceChildren(...issuers.map(issuerCard));
    Portal.initComponents?.($('[data-issuers]'));
  }

  Portal.lazy.register('issuers', { fetch: () => Portal.request(issuers), render: renderIssuers });

  /* Issuer actions --------------------------------------------------------------- */
  async function testConnection(issuer, button) {
    button.setAttribute('aria-busy', 'true');
    await Portal.request(null, { delay: 900 });
    button.removeAttribute('aria-busy');
    const variant = issuer.variants ? variantOf(issuer) : null;
    const ok = issuer.status === 'connected' && (!variant || variant.enabled);
    testResults.set(issuer.name, { ok, time: new Date(NOW).toISOString(), error: variant?.error });
    renderIssuers();
    if (ok) Portal.toast(`${issuer.name} connection OK`);
    else Portal.toast(`${issuer.name} test failed: ${variant?.label || ''} is not enabled`, { icon: 'alert' });
  }

  async function disconnect(issuer) {
    const ok = await Portal.confirm({
      title: `Disconnect ${issuer.name}?`, tone: 'danger', confirmLabel: 'Disconnect', cancelLabel: 'Stay connected',
      message: 'Portal stops syncing cardholders, cards and orders from this issuer, and card webhooks stop. Cards already issued keep working.',
      details: [['Issuer', issuer.name], ['Program', issuer.program], ['Cardholders', String(cardholders.filter((h) => h.issuer === issuer.name).length)]],
    });
    if (!ok) return;
    issuer.previousStatus = issuer.status;
    issuer.status = 'disconnected';
    testResults.delete(issuer.name);
    renderIssuers();
    Portal.toast(`${issuer.name} disconnected`, { icon: 'power' });
  }

  async function reconnect(issuer, button) {
    button.setAttribute('aria-busy', 'true');
    await Portal.request(null, { delay: 800 });
    issuer.status = issuer.previousStatus || 'connected';
    renderIssuers();
    Portal.toast(`${issuer.name} reconnected`);
  }

  /* Card webhooks ------------------------------------------------------------------- */
  function webhookRow(w) {
    const healthy = w.failed === 0;
    return el('li', { className: 'rows__item' }, [
      el('span', { className: 'rows__main' }, [
        el('span', { className: 'u-mono', text: w.event }),
        el('span', { className: 'rows__sub' }, [Portal.copyable(w.endpoint, { mono: false, label: 'Copy endpoint URL' }), `last ${fmt.relative(w.last, NOW)}`]),
      ]),
      el('span', { className: 'rows__meta' }, [
        el('span', { className: 'u-muted', text: `${fmt.count(w.delivered)} delivered · ${fmt.count(w.failed)} failed` }),
        Portal.badge(healthy ? 'delivered' : 'retrying', healthy ? 'Healthy' : 'Retrying'),
        el('a', { className: 'btn btn--ghost btn--sm btn--icon', attrs: { href: `webhooks.html?event=${encodeURIComponent(w.event)}`, 'aria-label': `Open deliveries for ${w.event}` } }, [iconEl('chevron-right')]),
      ]),
    ]);
  }

  Portal.lazy.register('card-webhooks', {
    fetch: () => Portal.request(webhooks),
    render: () => $('[data-webhooks]').replaceChildren(...webhooks.map(webhookRow)),
  });

  /* Search palette entries ------------------------------------------------------------ */
  Portal.searchIndex = issuers.map((i) => ({ label: `${i.name} cardholders`, hint: STATUS_LABEL[i.status], run: () => { window.location.href = `cardholders.html?issuer=${encodeURIComponent(i.name)}`; } }));
})();
