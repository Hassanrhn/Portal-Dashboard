/*
 * Card program: one page per card issuer (card-program.html?issuer=Axys|Hypercard|Interlace, Axys when missing).
 * Page head with the issuer's own subtitle, Partner Balance and Onboard cardholder. Interlace adds its flavour
 * (Merchant of record INTERLACE vs Gateway INTERLACE_GATEWAY, not enabled for this partner) and what to expect.
 * The KPI strip and the Card orders panel come from card-orders.js, locked to this issuer by data-orders-locked
 * (same columns, actions and order drawer). Below: Direct record lookup (cardholder ID or issued card ID) and two
 * tables, every cardholder in the tenant with their status at this issuer, and the cards this issuer has issued.
 * Cardholder and card details live on the Cardholders page: View and Enroll go to cardholders.html?cardholder=<id>,
 * a card adds &card=<cardId>.
 */
(function () {
  'use strict';

  const Portal = window.Portal;
  const { el, btn } = Portal;
  const { issuerMark, enrolmentInfo, cardBadge, issuers, cardholders, cards } = Portal.data.cards;
  const $ = (s, scope = document) => scope.querySelector(s);

  const params = new URLSearchParams(window.location.search);
  const issuer = issuers.find((i) => i.name.toLowerCase() === (params.get('issuer') || '').toLowerCase()) || issuers[0];
  const name = issuer.name;

  const SUBTITLE = {
    Axys: 'Manage your corporate spenders, physical and virtual issuance, and compliance statuses.',
    Hypercard: 'Manage your corporate spenders, catalogue-based issuance, and asynchronous activations.',
    Interlace: `Virtual USD cards, funded in USDT. Onboard a cardholder, wait for Interlace's decision, then issue and top up cards.`,
  };

  const holderUrl = (id, cardId) => `cardholders.html?cardholder=${encodeURIComponent(id)}${cardId ? `&card=${encodeURIComponent(cardId)}` : ''}`;
  const go = (url) => { window.location.href = url; };

  /* Page head ------------------------------------------------------------------------ */
  document.title = `${name} program · Portal`;
  $('[data-program-title]').textContent = `${name} program`;
  $('[data-program-sub]').textContent = SUBTITLE[name] || `Onboard cardholders with ${name}, then issue and top up their cards.`;
  $('[data-program-mark]').replaceWith(issuerMark(name, { size: 'lg' }));
  $('[data-onboard]').setAttribute('href', `cardholders.html?issuer=${encodeURIComponent(name)}&new=1`);
  $('[data-all-orders]').setAttribute('href', `card-orders.html?issuer=${encodeURIComponent(name)}`);
  $('[data-lookup-sub]').textContent = `Jump straight to ${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name} cardholder or an issued card by its public ID.`;
  $('[data-holders-title]').textContent = `${name} cardholders`;
  $('[data-cards-title]').textContent = `${name} ledger`;

  /* Interlace: flavour and what to expect ---------------------------------------------- */
  function interlaceBlock() {
    const host = $('[data-interlace]');
    let current = issuer.variants[0];
    const toggle = el('div', { className: 'segmented segmented--sm', attrs: { role: 'radiogroup', 'aria-label': 'Interlace flavour', 'data-segmented': '' } },
      issuer.variants.map((v) => el('button', { className: 'segmented__option', text: `${v.label} (${v.providerKey})`, attrs: { type: 'button', role: 'radio', 'aria-checked': String(v === current), 'data-value': v.providerKey } })));
    const status = el('div', { className: 'cp-flavour__status' });
    const expect = el('ul', { className: 'issuer__list cp-expect' });

    function paint() {
      status.replaceChildren(
        Portal.badge(current.enabled ? 'connected' : 'disabled', current.enabled ? 'Enabled' : 'Not enabled for your account'),
        current.enabled
          ? el('span', { className: 't-meta', text: 'The lists below and new cardholders use this flavour. Existing people and cards keep their own.' })
          : el('span', { className: 'field__error', text: `Every call with this provider key answers 400: ${current.error}. Ask us to enable it.` }),
      );
      expect.replaceChildren(...[
        'Paid only in USDT on TRON or BNB Smart Chain (BSC), and priced to the cent.',
        'Interlace checks the person from an identity document, sent again on every attempt.',
        'First name, a space and last name may be at most 23 characters together.',
        'Cards print the cardholder’s own name and have no PIN.',
        current.providerKey === 'INTERLACE_GATEWAY'
          ? 'Gateway: every paid order waits for our team to fund the card account by hand — “Paid — our team is funding the card”.'
          : 'Merchant of record: the decision usually arrives within minutes, and paid orders are carried out by the platform.',
      ].map((text) => el('li', { text })));
    }
    toggle.addEventListener('segmented:change', (e) => { current = issuer.variants.find((v) => v.providerKey === e.detail.value) || current; paint(); });
    paint();

    host.replaceChildren(
      el('section', { className: 'card', attrs: { 'aria-label': 'Interlace flavour' } }, [el('div', { className: 'card__body cp-flavour' }, [
        el('span', { className: 'cp-label', text: 'Interlace flavour' }), toggle, status,
      ])]),
      el('section', { className: 'card', attrs: { 'aria-labelledby': 'cp-expect-title' } }, [el('div', { className: 'card__body cp-flavour' }, [
        el('h2', { className: 'card__title', text: 'What to expect with Interlace', attrs: { id: 'cp-expect-title' } }), expect,
      ])]),
    );
    host.hidden = false;
    Portal.initComponents?.(host);
  }
  if (issuer.variants) interlaceBlock();

  /* Direct record lookup ---------------------------------------------------------------- */
  const kind = $('[data-lookup-kind]');
  const input = $('[data-lookup-id]');
  function lookup() {
    const id = input.value.trim().toLowerCase();
    if (!id) { Portal.fieldError(input, 'Enter an ID to look up.'); input.focus(); return; }
    if (kind.value === 'card') {
      const card = cards.find((c) => c.id.toLowerCase() === id);
      if (!card) { Portal.fieldError(input, 'No issued card has this ID. Check it and try again.'); input.focus(); return; }
      Portal.fieldError(input, '');
      go(holderUrl(card.cardholderId, card.id));
      return;
    }
    const holder = cardholders.find((h) => h.id.toLowerCase() === id);
    if (!holder) { Portal.fieldError(input, 'No cardholder has this ID. Check it and try again.'); input.focus(); return; }
    Portal.fieldError(input, '');
    go(holderUrl(holder.id));
  }
  $('[data-lookup-go]').addEventListener('click', lookup);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); lookup(); } });
  input.addEventListener('input', () => { if (input.getAttribute('aria-invalid') === 'true') Portal.fieldError(input, ''); });
  kind.addEventListener('change', () => Portal.fieldError(input, ''));

  /* Cardholders at this issuer ------------------------------------------------------------ */
  // Every cardholder in the tenant, with their enrolment at this issuer (Not enrolled when they were never sent).
  const statusHere = (h) => h.enrolments.find((e) => e.issuer === name)?.status || null;
  const enrolled = (h) => statusHere(h) !== null;
  const rowAction = (label, variant, url) => btn(label, { size: 'sm', variant, onClick: (e) => { e.stopPropagation(); go(url); } });

  const holdersTable = Portal.dataTable($('[data-holders-table]'), {
    pageSize: 8,
    onRowClick: (h) => go(holderUrl(h.id)),
    rowLabel: (h) => `cardholder ${h.name}`,
    empty: { icon: 'user', title: 'No cardholders found in your tenant.', text: 'Onboard a cardholder to get started.' },
    columns: [
      { label: 'ID / name', filter: { type: 'text', value: (h) => `${h.name} ${h.email} ${h.id}`, placeholder: 'Name, email or ID' }, render: (h) => el('span', { className: 'cp-cell' }, [
        el('span', { text: h.name, attrs: { title: h.email } }), el('span', { className: 'cell-sub u-mono', text: h.id }),
      ]) },
      { label: `${name} status`, filter: { type: 'options', value: (h) => enrolmentInfo(statusHere(h)).label }, render: (h) => { const info = enrolmentInfo(statusHere(h), name); return Portal.badge(info.tone, info.label); } },
      { label: 'Action', className: 'cp-action', render: (h) => (enrolled(h) ? rowAction('View', 'ghost', holderUrl(h.id)) : rowAction('Enroll', undefined, holderUrl(h.id))) },
    ],
  });
  Portal.lazy.register('program-cardholders', {
    fetch: () => Portal.request(cardholders),
    // Enrolled with this issuer first, then everyone else; newest first inside each.
    render: () => holdersTable.setRows([...cardholders.filter(enrolled), ...cardholders.filter((h) => !enrolled(h))]),
  });

  /* Ledger: cards this issuer has issued ----------------------------------------------------- */
  const mine = () => cards.filter((c) => c.issuer === name);
  const cardsTable = Portal.dataTable($('[data-cards-table]'), {
    pageSize: 8,
    onRowClick: (c) => go(holderUrl(c.cardholderId, c.id)),
    rowLabel: (c) => `card ending ${c.last4}`,
    empty: { icon: 'cards', title: 'No cards issued yet.', text: 'Cards appear here once an order for an approved cardholder is carried out.' },
    columns: [
      { label: 'Card / type', filter: { type: 'text', value: (c) => `${c.last4} ${c.id} ${c.product}`, placeholder: 'Last 4, card ID or product' }, render: (c) => el('span', { className: 'cp-cell' }, [
        el('span', { className: 'u-mono', text: `${c.bin}******${c.last4}`, attrs: { title: c.id } }), el('span', { className: 'cell-sub', text: `${Portal.fmt.humanize(c.type)} · ${c.currency}` }),
      ]) },
      { label: 'Status', filter: { type: 'options', value: (c) => cardBadge(c).textContent }, render: cardBadge },
      { label: 'Action', className: 'cp-action', render: (c) => rowAction('View', 'ghost', holderUrl(c.cardholderId, c.id)) },
    ],
  });
  Portal.lazy.register('program-cards', { fetch: () => Portal.request(cards), render: () => cardsTable.setRows(mine()) });

  /* Search palette: this issuer's people and cards on top of its orders ----------------------- */
  Portal.searchIndex = [
    ...cardholders.filter(enrolled).slice(0, 30).map((h) => ({ label: h.name, hint: `${h.email} · ${enrolmentInfo(statusHere(h)).label}`, run: () => go(holderUrl(h.id)) })),
    ...(Portal.searchIndex || []),
  ];
})();
