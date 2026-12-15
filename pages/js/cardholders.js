/*
 * Cardholders: KPI strip + filterable list of people in the card program (issuer is a filter, not a page).
 * Tabs group the enrolment status with the person's issuer: Approved · In review (DRAFT, PENDING, UNDER_REVIEW) ·
 * Declined (COMPLIANCE_DECLINE, ADMIN_DECLINE, ERROR) · Suspended (SUSPENDED, OFFBOARDED).
 * Row drawer: what the enrolment means, profile, enrolments with their one next step (Enroll for <issuer>, Initiate
 * KYC simulation on a DRAFT, Send documents again on ERROR, Issue new card once APPROVED), history, cards and orders.
 * A card opens its own view: lifecycle, reveal (60 s), balance, fund, freeze with a reason, change PIN, top-ups and
 * transactions. "Correct a draft profile" is offered only for a DRAFT enrolment (PUT /cards/cardholders/{id}/profile).
 * "Add cardholder" validates the profile and an identity document, and creates a PENDING enrolment.
 * URL filters (?issuer=Axys&enrolment=review&q=…) let Issuers and other pages deep-link here.
 */
(function () {
  'use strict';

  const Portal = window.Portal;
  const { el, btn, iconEl, fmt } = Portal;
  const {
    NOW, GENDER, CARD_STATUS_LABEL, REVEAL_SECONDS, issuerMark, chipOf, issuers, cardholders, cards, orders,
    enrolmentInfo, enrolmentGroup, enrolmentOf, enrolmentStatus, cardBadge, requestCardStatus, formDialog, sensitiveOf, canReveal,
  } = Portal.data.cards;
  const { countries } = Portal;
  const $ = (s, scope = document) => scope.querySelector(s);

  const ISSUER_NAMES = issuers.map((i) => i.name);
  const GROUPS = ['all', 'approved', 'review', 'declined', 'suspended'];
  const NAME = /^[\p{L}][\p{L}' -]{0,39}$/u;
  const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i;
  const PHONE = /^[0-9 ]{6,15}$/;
  const DOC_NUMBER = /^[A-Za-z0-9-]{4,20}$/;
  const PIN = /^\d{4}$/;
  const MIN_AGE = 18;
  const INTERLACE_MAX_NAME = 23;     // first name + space + last name
  const MAX_POSTAL = 15;
  const DOCUMENT_TYPES = [['PASSPORT', 'Passport', false], ['NATIONAL_ID', 'National ID card', true], ['DRIVING_LICENCE', 'Driving licence', true]];

  const filters = { q: '', group: 'all', issuer: '' };
  const params = new URLSearchParams(window.location.search);
  if (ISSUER_NAMES.includes(params.get('issuer'))) filters.issuer = params.get('issuer');
  if (GROUPS.includes(params.get('enrolment'))) filters.group = params.get('enrolment');
  if (params.get('q')) filters.q = params.get('q').slice(0, 80);

  const issuerOf = (name) => issuers.find((i) => i.name === name);
  const countryOf = (code) => countries.find((c) => c.code === code);
  const dialOf = (phone) => countries.find((c) => phone.startsWith(`${c.dial} `));
  const groupOf = (h) => enrolmentGroup(enrolmentStatus(h));

  /* Flags, phone numbers and card networks ------------------------------------------------ */
  function withFlag(code, text) {
    const flag = Portal.flag(code);
    flag.setAttribute('aria-hidden', 'true');
    return el('span', { className: 'with-flag' }, [flag, text]);
  }
  const countryLabel = (code) => withFlag(code, countryOf(code)?.name || code);
  const phoneLabel = (phone) => (dialOf(phone) ? withFlag(dialOf(phone).code, phone) : phone);
  const issuerLabel = (issuer, text = issuer) => issuerMark(issuer, { text });
  const enrolmentBadge = (status, issuer) => { const info = enrolmentInfo(status, issuer); return Portal.badge(info.tone, info.label); };

  /** Searchable dial-code select (flag + code, country name as hint) beside the local number. */
  function phoneInput(id, phone = '', fallback = 'AE') {
    const current = dialOf(phone);
    const dial = el('select', { className: 'select', attrs: { id: `${id}-dial`, 'aria-label': 'Phone country code' } }, Portal.countryOptions({ dial: true, selected: current?.code || fallback }));
    const number = el('input', { className: 'input', attrs: { id, type: 'tel', maxlength: '15', inputmode: 'tel', autocomplete: 'off', placeholder: '50 123 4567', value: current ? phone.slice(current.dial.length + 1) : phone } });
    return { dial, number, node: el('div', { className: 'phone-row' }, [dial, number]), value: () => `${countryOf(dial.value).dial} ${number.value.trim()}` };
  }
  const countrySelect = (id, selected = '') => el('select', { className: 'select select--block', attrs: { id } }, Portal.countryOptions({ selected, placeholder: 'Select a country' }));
  /** Issuer select: each option shows the issuer's own logo. One CARDS key reaches all of them. */
  const issuerSelect = (id, selected = '') => el('select', { className: 'select select--block', attrs: { id } }, issuers.map((i) => el('option', {
    text: i.name, attrs: { value: i.name, disabled: i.status !== 'connected', selected: i.name === selected, 'data-img': i.logo },
  })));
  const cardsOf = (holder) => cards.filter((c) => c.cardholderId === holder.id);
  // Sample photos exist for the seeded cardholders only; people added in this session show initials.
  const PHOTO_IDS = new Set(cardholders.map((h) => h.id));
  const avatarOf = (holder, size) => Portal.avatar({ src: PHOTO_IDS.has(holder.id) ? `assets/avatars/${holder.id}.svg` : null, name: holder.name, size });
  const nowIso = () => new Date(NOW).toISOString();

  /* KPIs ---------------------------------------------------------------------- */
  function renderKpis() {
    const total = cardholders.length;
    const count = (group) => cardholders.filter((h) => groupOf(h) === group).length;
    const active = cards.filter((c) => c.status === 'active').length;
    const set = (key, value, meta) => { $(`[data-kpi="${key}"]`).textContent = fmt.count(value); $(`[data-kpi-meta="${key}"]`).textContent = meta; };
    set('total', total, `${issuers.filter((i) => i.status === 'connected').length} issuers connected`);
    set('verified', count('approved'), `${Math.round((count('approved') / Math.max(1, total)) * 100)}% of cardholders`);
    set('pending', count('review'), `${count('declined')} declined · ${count('suspended')} suspended`);
    set('cards', active, `${cards.filter((c) => c.status === 'on_hold').length} frozen · ${cards.filter((c) => c.status === 'not_activated').length} being prepared`);
  }
  Portal.lazy.register('cardholder-kpis', { fetch: () => Portal.request(cardholders), render: renderKpis });

  /* Table --------------------------------------------------------------------------- */
  const table = Portal.dataTable($('[data-table]'), {
    pageSize: 12,
    onRowClick: openCardholder,
    rowLabel: (h) => `cardholder ${h.name}`,
    empty: { icon: 'search', title: 'No cardholders match these filters', text: 'Try another tab or issuer, or clear the filters.', action: btn('Clear filters', { onClick: clearFilters }) },
    columns: [
      { label: 'Cardholder', filter: { type: 'text', value: (h) => `${h.name} ${h.email} ${h.id}`, placeholder: 'Name, email or ID' }, render: (h) => el('span', { className: 'table__lead' }, [
        avatarOf(h),
        el('span', {}, [h.name, el('span', { className: 'cell-sub u-mono', text: h.id })]),
      ]) },
      { label: 'Email', filter: { type: 'text', value: (h) => h.email, placeholder: 'name@example.com' }, render: (h) => el('span', { className: 'u-muted', text: h.email }) },
      { label: 'Issuer', filter: { type: 'options', value: (h) => h.issuer }, render: (h) => issuerMark(h.issuer) },
      { label: 'Enrolment', filter: { type: 'options', value: (h) => enrolmentInfo(enrolmentStatus(h)).label }, render: (h) => enrolmentBadge(enrolmentStatus(h), h.issuer) },
      { label: 'Created', num: true, filter: { type: 'date', value: (h) => h.created }, render: (h) => el('span', { className: 'u-muted', text: fmt.date(h.created) }) },
    ],
  });

  function matches(h, { ignoreGroup = false } = {}) {
    const q = filters.q.trim().toLowerCase();
    return (!q || [h.id, h.name, h.email].some((v) => v.toLowerCase().includes(q)))
      && (ignoreGroup || filters.group === 'all' || groupOf(h) === filters.group)
      && (!filters.issuer || h.issuer === filters.issuer);
  }

  function apply() {
    const base = cardholders.filter((h) => matches(h, { ignoreGroup: true }));
    document.querySelectorAll('[data-count]').forEach((node) => {
      const group = node.dataset.count;
      node.textContent = fmt.count(group === 'all' ? base.length : base.filter((h) => groupOf(h) === group).length);
    });
    table.setRows(base.filter((h) => filters.group === 'all' || groupOf(h) === filters.group));
    $('[data-clear]').hidden = !(filters.q || filters.group !== 'all' || filters.issuer);
  }

  function syncControls() {
    $('[data-filter="q"]').value = filters.q;
    $('[data-filter="issuer"]').value = filters.issuer;
    $('[data-filter="enrolment"]').portalSelect?.(filters.group);
  }

  function clearFilters() {
    Object.assign(filters, { q: '', group: 'all', issuer: '' });
    syncControls();
    apply();
  }

  let searchTimer;
  $('[data-filter="q"]').addEventListener('input', (event) => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => { filters.q = event.target.value; apply(); }, 150);
  });
  $('[data-filter="issuer"]').addEventListener('change', (event) => { filters.issuer = event.target.value; apply(); });
  $('[data-filter="enrolment"]').addEventListener('segmented:change', (event) => { filters.group = event.detail.value; apply(); });
  $('[data-clear]').addEventListener('click', clearFilters);

  Portal.lazy.register('cardholders', {
    fetch: () => Portal.request(cardholders),
    render: () => { syncControls(); apply(); },
  });

  /* Shared drawer pieces ------------------------------------------------------------ */
  const kv = (pairs) => el('dl', { className: 'kv' }, pairs.filter(Boolean).flatMap(([k, v]) => [el('dt', { text: k }), el('dd', {}, [v])]));
  const section = (title, children, aside) => el('section', { className: 'drawer__section' }, [
    aside ? el('div', { className: 'field__row' }, [el('h3', { className: 'drawer__section-title', text: title }), aside]) : el('h3', { className: 'drawer__section-title', text: title }),
    ...children,
  ]);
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
  const smallTable = (heads, rows, empty) => (rows.length
    ? el('div', { className: 'table-wrap' }, [el('table', { className: 'table' }, [
      el('thead', {}, [el('tr', {}, heads.map(([h, num]) => el('th', { text: h, className: num ? 'num' : '' })))]),
      el('tbody', {}, rows.map((cells) => el('tr', {}, cells.map((c, i) => el('td', { className: heads[i][1] ? 'num' : '' }, [c]))))),
    ])])
    : el('p', { className: 't-meta', text: empty }));

  /* Identity document (POST …/enrolments identityDocument; never stored) -------------------- */
  function documentFields(prefix) {
    const f = {
      type: el('select', { className: 'select select--block', attrs: { id: `${prefix}-doc-type` } }, DOCUMENT_TYPES.map(([v, t]) => el('option', { text: t, attrs: { value: v } }))),
      number: el('input', { className: 'input', attrs: { id: `${prefix}-doc-number`, maxlength: '20', autocomplete: 'off', placeholder: 'G12345678' } }),
      issued: el('input', { className: 'input', attrs: { id: `${prefix}-doc-issued`, type: 'date', max: new Date(NOW).toISOString().slice(0, 10) } }),
      expires: el('input', { className: 'input', attrs: { id: `${prefix}-doc-expires`, type: 'date', min: new Date(NOW).toISOString().slice(0, 10) } }),
      front: el('input', { className: 'input', attrs: { id: `${prefix}-doc-front`, type: 'file', accept: 'image/jpeg,image/png' } }),
      back: el('input', { className: 'input', attrs: { id: `${prefix}-doc-back`, type: 'file', accept: 'image/jpeg,image/png' } }),
      selfie: el('input', { className: 'input', attrs: { id: `${prefix}-doc-selfie`, type: 'file', accept: 'image/jpeg,image/png' } }),
    };
    const backField = field(`${prefix}-doc-back`, 'Back of the document', f.back, 'JPEG or PNG. Needed for every type but a passport.');
    const syncBack = () => { backField.hidden = !DOCUMENT_TYPES.find(([v]) => v === f.type.value)[2]; };
    f.type.addEventListener('change', syncBack);
    syncBack();
    const wide = (node) => el('div', { className: 'span-2' }, [node]);
    const nodes = [
      wide(field(`${prefix}-doc-type`, 'Document type', f.type)),
      field(`${prefix}-doc-number`, 'Document number', f.number),
      el('span'),
      field(`${prefix}-doc-issued`, 'Issue date', f.issued),
      field(`${prefix}-doc-expires`, 'Expiry date', f.expires),
      wide(field(`${prefix}-doc-front`, 'Front of the document', f.front, 'JPEG or PNG.')),
      wide(backField),
      wide(field(`${prefix}-doc-selfie`, 'Selfie', f.selfie, 'A clear photo of the person’s face. JPEG or PNG.')),
    ];
    const image = (input, required, label) => {
      const file = input.files?.[0];
      if (!file) return Portal.fieldError(input, required ? `Add the ${label}.` : '');
      return Portal.fieldError(input, ['image/jpeg', 'image/png'].includes(file.type) ? '' : 'Use a JPEG or PNG image.');
    };
    const validate = () => [
      [f.number, Portal.fieldError(f.number, DOC_NUMBER.test(f.number.value.trim()) ? '' : 'Enter the document number (4 to 20 letters or digits).')],
      [f.issued, Portal.fieldError(f.issued, f.issued.value ? '' : 'Enter the issue date.')],
      [f.expires, Portal.fieldError(f.expires, !f.expires.value ? 'Enter the expiry date.' : f.expires.value <= f.issued.value ? 'The expiry date must be after the issue date.' : '')],
      [f.front, image(f.front, true, 'front of the document')],
      [f.back, image(f.back, !backField.hidden, 'back of the document')],
      [f.selfie, image(f.selfie, true, 'selfie')],
    ];
    return { f, nodes, validate };
  }

  /* Cardholder drawer ------------------------------------------------------------------ */
  function cardRow(card, holder, drawer) {
    const pan = `•••• ${card.last4}`;
    const switchable = card.status === 'active' || card.status === 'on_hold';
    const toggle = switchable ? el('button', {
      className: 'switch',
      attrs: { type: 'button', role: 'switch', 'aria-checked': String(card.status === 'active'), 'aria-label': `Card ${pan} active`, disabled: !!card.pending },
      on: { click: (e) => { e.stopPropagation(); requestCardStatus(card, holder, () => rerender(holder, drawer)); } },
    }) : null;
    return el('li', { className: 'rows__item' }, [
      el('button', { className: 'table__lead ch-cardlink', attrs: { type: 'button', 'aria-label': `Open card ${pan}` }, on: { click: () => showCard(card, holder, drawer) } }, [
        issuerMark(card.issuer),
        el('span', { className: 'rows__main' }, [
          el('span', { className: 'card-row__pan', text: pan }),
          el('span', { className: 'rows__sub', text: `${fmt.humanize(card.type)} · ${card.currency} · ${card.product}` }),
        ]),
      ]),
      el('span', { className: 'rows__meta' }, [
        card.status === 'active' ? el('a', { className: 'btn btn--ghost btn--sm', attrs: { href: `card-orders.html?new=1&card=${encodeURIComponent(card.id)}`, 'aria-label': `Top up card ${pan}` } }, [iconEl('plus'), 'Top up']) : null,
        cardBadge(card), toggle ? el('span', { className: 'card-row__switch' }, [toggle]) : null,
      ]),
    ]);
  }

  // The drawer can be on the profile or on one card; a freeze answered later repaints whichever is showing.
  const views = new WeakMap();
  function rerender(holder, drawer) {
    if (!drawer.el.isConnected) { renderKpis(); return; }
    const view = views.get(drawer);
    if (view?.card) showCard(view.card, holder, drawer, { keepScroll: true });
    else drawer.setBody(detailBody(holder, drawer));
    renderKpis();
  }

  function cardsSection(holder, drawer) {
    const list = cardsOf(holder);
    const approved = enrolmentStatus(holder) === 'APPROVED';
    const order = approved ? el('a', { className: 'btn btn--sm', attrs: { href: `card-orders.html?new=1&cardholder=${encodeURIComponent(holder.id)}` } }, [iconEl('plus'), 'Issue new card']) : null;
    const content = list.length
      ? el('ul', { className: 'rows' }, list.map((c) => cardRow(c, holder, drawer)))
      : el('div', { className: 'empty' }, [
        el('span', { className: 'empty__icon' }, [iconEl('cards')]),
        el('p', { className: 'empty__title', text: 'No cards yet' }),
        el('p', { className: 'empty__text', text: approved ? 'Issue a virtual or physical card for this cardholder.' : 'Cards can be issued once the issuer approves this person.' }),
      ]);
    return section('Cards', [content], order);
  }

  /** GET /cards/orders?cardholderPublicId=… : this person's new cards and top-ups. */
  function ordersSection(holder) {
    const mine = new Set(cardsOf(holder).map((c) => c.id));
    const list = orders.filter((o) => o.cardholderId === holder.id || mine.has(o.cardId));
    const all = el('a', { className: 'btn btn--ghost btn--sm', attrs: { href: `card-orders.html?state=all&q=${encodeURIComponent(holder.id)}` } }, ['All orders', iconEl('arrow-right')]);
    if (!list.length) return section('Card orders', [el('p', { className: 't-meta', text: 'No orders yet.' })]);
    return section(`Card orders · ${list.length}`, [el('ul', { className: 'rows' }, list.slice(0, 5).map((o) => el('li', { className: 'rows__item' }, [
      el('a', { className: 'rows__main inline-link', attrs: { href: `card-orders.html?order=${encodeURIComponent(o.id)}` } }, [
        el('span', { text: `${o.kind === 'deposit' ? 'Top-up' : 'New card'} · ${o.amount} ${o.amountCurrency}` }),
        el('span', { className: 'rows__sub', text: `${o.instruction?.amount || o.payable} USDT · ${o.paymentSource === 'partner_balance' ? 'Balance' : o.network} · ${fmt.date(o.created)}` }),
      ]),
      Portal.badge(...chipOf(o)),
    ])))], all);
  }

  /** The one next step an enrolment allows. */
  function enrolmentAction(holder, e, drawer) {
    if (e.status === 'APPROVED' && e.issuer === holder.issuer) return el('a', { className: 'btn btn--sm', attrs: { href: `card-orders.html?new=1&cardholder=${encodeURIComponent(holder.id)}` } }, ['Issue new card']);
    if (e.status === 'DRAFT') return btn('Initiate KYC simulation', { size: 'sm', onClick: (ev) => simulateKyc(holder, e, drawer, ev.currentTarget) });
    if (e.status === 'ERROR') return btn('Send documents again', { size: 'sm', variant: 'primary', onClick: () => sendDocuments(holder, e.issuer, drawer) });
    return null;
  }

  function enrolmentsSection(holder, drawer) {
    const rows = holder.enrolments.map((e) => el('li', { className: 'rows__item' }, [
      el('span', { className: 'table__lead' }, [issuerMark(e.issuer), el('span', { className: 'rows__main' }, [
        el('span', { text: e.issuer }),
        el('span', { className: 'rows__sub', text: e.message ? `${e.reason} · ${e.message}` : `Sent ${fmt.dateTime(e.created)}` }),
      ])]),
      el('span', { className: 'rows__meta' }, [enrolmentAction(holder, e, drawer), enrolmentBadge(e.status, e.issuer)]),
    ]));
    const missing = issuers.filter((i) => i.status === 'connected' && !holder.enrolments.some((e) => e.issuer === i.name));
    missing.forEach((i) => rows.push(el('li', { className: 'rows__item' }, [
      el('span', { className: 'table__lead' }, [issuerMark(i.name), el('span', { className: 'rows__main' }, [el('span', { text: i.name }), el('span', { className: 'rows__sub', text: 'Not enrolled' })])]),
      el('span', { className: 'rows__meta' }, [btn(`Enroll for ${i.name}`, { size: 'sm', onClick: () => (i.name === 'Interlace' ? sendDocuments(holder, i.name, drawer, true) : enrol(holder, i.name, drawer)) }), enrolmentBadge(null)]),
    ])));
    return section('Enrolments', [el('ul', { className: 'rows' }, rows)]);
  }

  function detailBody(holder, drawer) {
    views.set(drawer, { card: null });
    const status = enrolmentStatus(holder);
    const info = enrolmentInfo(status, holder.issuer);
    const group = enrolmentGroup(status);
    const tone = { approved: 'success', review: 'warning', declined: 'danger', suspended: status === 'SUSPENDED' ? 'danger' : '' }[group] || '';
    return [
      info.detail ? el('div', { className: `note${tone ? ` note--${tone}` : ''}` }, [iconEl(group === 'approved' ? 'check-circle' : group === 'review' ? 'clock' : 'info'), el('span', {}, [el('b', { text: `${info.label}: ` }), info.detail])]) : null,
      section('Profile', [kv([
        ['Cardholder ID', Portal.copyable(holder.id)],
        ['Email', Portal.copyable(holder.email, { mono: false, label: 'Copy email' })],
        ['Phone', phoneLabel(holder.phone)],
        holder.dob ? ['Date of birth', fmt.date(`${holder.dob}T00:00:00Z`)] : null,
        ['Issuer', issuerLabel(holder.issuer)],
        ['Created', fmt.dateTime(holder.created)],
      ])]),
      enrolmentsSection(holder, drawer),
      holder.nationality ? section('Identity provenance', [kv([
        ['Nationality', countryLabel(holder.nationality)],
        ['Place of birth', countryLabel(holder.birthCountry)],
        ['Gender', GENDER[holder.gender] || 'Unspecified'],
        ['Calling code', dialOf(holder.phone) ? withFlag(dialOf(holder.phone).code, `${dialOf(holder.phone).dial} · ${dialOf(holder.phone).code}`) : '—'],
        ['Cell number', el('span', { className: 'u-mono', text: dialOf(holder.phone) ? holder.phone.slice(dialOf(holder.phone).dial.length + 1).replace(/\s/g, '') : holder.phone })],
      ])]) : null,
      holder.address ? section('Residential address', [kv([
        ['Address', [holder.address.line1, holder.address.line2].filter(Boolean).join(', ')],
        ['City', [holder.address.city, holder.address.state].filter(Boolean).join(', ')],
        ['Postal code', holder.address.postal],
        ['Country', countryLabel(holder.address.country)],
      ])]) : null,
      section('Enrolment history', [timeline(holder.events)], el('a', { className: 'btn btn--ghost btn--sm', attrs: { href: 'webhooks.html' } }, ['Webhooks', iconEl('arrow-right')])),
      cardsSection(holder, drawer),
      ordersSection(holder),
    ];
  }

  function footerFor(holder, drawer) {
    const items = enrolmentStatus(holder) === 'DRAFT'
      ? [{ label: 'Correct a draft profile', icon: 'edit', description: 'Only while the enrolment is a draft', onSelect: () => editForm(holder, drawer) }]
      : [];
    return [items.length ? Portal.menu.button(items) : null, el('span', { className: 'toolbar__spacer' }), btn('Close', { attrs: { 'data-dialog-close': '' } })].filter(Boolean);
  }

  function showDetail(holder, drawer) {
    drawer.setTitle(holder.name);
    drawer.setSubtitle(`${holder.email} · ${holder.issuer}`);
    drawer.setBody(detailBody(holder, drawer));
    drawer.setFooter(footerFor(holder, drawer));
  }

  function openCardholder(holder) {
    const drawer = Portal.drawer.open({ title: holder.name, subtitle: `${holder.email} · ${holder.issuer}`, leading: avatarOf(holder, 'lg') });
    showDetail(holder, drawer);
    return drawer;
  }

  const setEnrolment = (holder, e, status, title, tone) => {
    e.status = status;
    if (status !== 'ERROR') { e.reason = null; e.message = null; }
    holder.events.push({ title, desc: `cardholder.status_updated · ${status} · ${e.issuer}`, time: nowIso(), tone });
  };
  const refreshHolder = (holder, drawer) => { if (drawer.el.isConnected && !views.get(drawer)?.card) showDetail(holder, drawer); apply(); renderKpis(); };

  /** Dev only: walk a DRAFT through PENDING and UNDER_REVIEW to APPROVED. */
  async function simulateKyc(holder, e, drawer, button) {
    button.setAttribute('aria-busy', 'true');
    setEnrolment(holder, e, 'PENDING', 'KYC simulation started', 'warning');
    refreshHolder(holder, drawer);
    await Portal.request(null, { delay: 1200 });
    setEnrolment(holder, e, 'UNDER_REVIEW', 'Under review', 'warning');
    refreshHolder(holder, drawer);
    await Portal.request(null, { delay: 1500 });
    setEnrolment(holder, e, 'APPROVED', 'Approved', 'success');
    refreshHolder(holder, drawer);
    Portal.toast(`${holder.name} approved by ${e.issuer} (simulation)`);
  }

  async function enrol(holder, issuerName, drawer) {
    await Portal.request(null, { delay: 500 });
    const e = { issuer: issuerName, providerKey: issuerOf(issuerName).providerKey, status: 'PENDING', reason: null, message: null, created: nowIso() };
    holder.enrolments.push(e);
    holder.events.push({ title: `Enrolled for ${issuerName}`, desc: 'cardholder.status_updated · PENDING', time: nowIso(), tone: 'warning' });
    refreshHolder(holder, drawer);
    Portal.toast(`${holder.name} sent to ${issuerName}`);
  }

  /** Interlace verifies from the documents: they are sent on every attempt (ERROR → send again, or a first enrolment). */
  function sendDocuments(holder, issuerName, drawer, first = false) {
    const doc = documentFields('sd');
    drawer.setTitle(first ? `Enroll for ${issuerName}` : 'Send documents again');
    drawer.setBody([
      el('p', { className: 't-meta', text: `${issuerName} checks the person from their identity document. Documents are forwarded and never stored, so they are sent again on every attempt.` }),
      el('fieldset', { className: 'form-section' }, [el('legend', { className: 'form-section__title', text: 'Identity document' }), el('div', { className: 'form-grid form-grid--2' }, doc.nodes)]),
    ]);
    drawer.setFooter([
      btn('Back', { onClick: () => showDetail(holder, drawer) }),
      btn(first ? `Enroll for ${issuerName}` : 'Send documents', { variant: 'primary', onClick: async (ev) => {
        const bad = doc.validate().find(([, ok]) => !ok);
        if (bad) { bad[0].focus(); return; }
        ev.currentTarget.setAttribute('aria-busy', 'true');
        await Portal.request(null, { delay: 600 });
        const e = holder.enrolments.find((x) => x.issuer === issuerName);
        if (e) setEnrolment(holder, e, 'PENDING', 'Documents sent again', 'warning');
        else {
          holder.enrolments.push({ issuer: issuerName, providerKey: issuerOf(issuerName).providerKey, status: 'PENDING', reason: null, message: null, created: nowIso() });
          holder.events.push({ title: `Enrolled for ${issuerName}`, desc: 'cardholder.status_updated · PENDING', time: nowIso(), tone: 'warning' });
        }
        showDetail(holder, drawer);
        apply();
        renderKpis();
        Portal.toast(`Documents sent to ${issuerName}`);
      } }),
    ]);
    doc.f.number.focus();
  }

  /** PUT /cards/cardholders/{id}/profile: allowed only while the enrolment is DRAFT. */
  function editForm(holder, drawer) {
    const input = (id, value, attrs = {}) => el('input', { className: 'input', attrs: { id, value, maxlength: '40', autocomplete: 'off', ...attrs } });
    const first = input('ed-first', holder.first);
    const last = input('ed-last', holder.last);
    const email = input('ed-email', holder.email, { type: 'email', maxlength: '254', inputmode: 'email' });
    const dob = input('ed-dob', holder.dob, { type: 'date' });
    const phone = phoneInput('ed-phone', holder.phone);
    drawer.setTitle(`Correct ${holder.name}`);
    drawer.setBody([
      el('p', { className: 't-meta', text: `The profile can be corrected only while the ${holder.issuer} enrolment is a draft. Once it is sent, it can no longer change here.` }),
      el('div', { className: 'form-grid form-grid--2' }, [field('ed-first', 'First name', first), field('ed-last', 'Last name', last), el('div', { className: 'span-2' }, [field('ed-email', 'Email', email)]), field('ed-dob', 'Date of birth', dob), el('div', { className: 'span-2' }, [field('ed-phone', 'Phone', phone.node, 'Choose the country code, then enter the number without it.')])]),
    ]);
    drawer.setFooter([
      btn('Back', { onClick: () => showDetail(holder, drawer) }),
      btn('Save draft', { variant: 'primary', onClick: () => {
        const checks = [
          [first, Portal.fieldError(first, NAME.test(first.value.trim()) ? '' : 'Enter a first name using letters only.')],
          [last, Portal.fieldError(last, NAME.test(last.value.trim()) ? '' : 'Enter a last name using letters only.')],
          [email, Portal.fieldError(email, EMAIL.test(email.value.trim()) ? '' : 'Enter a valid email address.')],
          [dob, Portal.fieldError(dob, dob.value && ageOn(dob.value, NOW) >= MIN_AGE ? '' : `Cardholders must be ${MIN_AGE} or older.`)],
          [phone.number, Portal.fieldError(phone.number, PHONE.test(phone.number.value.trim()) ? '' : 'Enter 6 to 15 digits, without the country code.')],
        ];
        const bad = checks.find(([, ok]) => !ok);
        if (bad) { bad[0].focus(); return; }
        Object.assign(holder, { first: first.value.trim(), last: last.value.trim(), email: email.value.trim().toLowerCase(), dob: dob.value, phone: phone.value() });
        holder.name = `${holder.first} ${holder.last}`;
        showDetail(holder, drawer);
        apply();
        Portal.toast('Draft profile corrected');
      } }),
    ]);
    first.focus();
  }

  /* Card view: lifecycle, reveal, balance, actions, top-ups, transactions ------------------- */
  const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  function revealBox(card) {
    const box = el('div', { className: 'ch-reveal' });
    let timer = 0;
    const hidden = () => {
      window.clearInterval(timer);
      box.replaceChildren(
        el('span', { className: 'u-mono', text: `•••• •••• •••• ${card.last4}` }),
        btn('Reveal PAN & CVV', { size: 'sm', iconName: 'eye', attrs: { disabled: !canReveal(card) }, onClick: async (e) => {
          e.currentTarget.setAttribute('aria-busy', 'true');
          await Portal.request(null, { delay: 500 });    // GET /cards/{id}/sensitive (throttled, audited)
          shown();
        } }),
      );
    };
    const shown = () => {
      const d = sensitiveOf(card);
      let left = REVEAL_SECONDS;
      const count = el('span', { className: 'badge badge--warning', text: `Hides in ${clock(left)}` });
      box.replaceChildren(
        kv([['Card number', Portal.copyable(d.pan.replace(/ /g, ''))], ['Expires', Portal.copyable(d.expiry)], ['CVV', Portal.copyable(d.cvv)]]),
        el('span', { className: 'ch-reveal__row' }, [count, btn('Hide now', { size: 'sm', variant: 'ghost', iconName: 'eye-off', onClick: hidden })]),
      );
      timer = window.setInterval(() => {
        left -= 1;
        if (left <= 0 || !box.isConnected) { hidden(); return; }
        count.textContent = `Hides in ${clock(left)}`;
      }, 1000);
    };
    hidden();
    return box;
  }

  function changePin(card) {
    const current = el('input', { className: 'input', attrs: { id: 'pin-current', type: 'password', inputmode: 'numeric', maxlength: '4', autocomplete: 'off' } });
    const next = el('input', { className: 'input', attrs: { id: 'pin-new', type: 'password', inputmode: 'numeric', maxlength: '4', autocomplete: 'off' } });
    formDialog({
      title: `Change PIN for •••• ${card.last4}`, confirmLabel: 'Change PIN',
      body: [el('p', { text: 'PUT /cards/{id}/pin. Both PINs are exactly 4 digits.' }), field('pin-current', 'Current PIN', current), field('pin-new', 'New PIN', next)],
      onConfirm: () => {
        const a = Portal.fieldError(current, PIN.test(current.value) ? '' : 'Enter the current 4-digit PIN.');
        const b = Portal.fieldError(next, !PIN.test(next.value) ? 'Enter a new 4-digit PIN.' : next.value === current.value ? 'Choose a PIN different from the current one.' : '');
        return a && b;
      },
    }).then((ok) => { if (ok) Portal.toast('PIN change requested — waiting for the issuer'); });
  }

  function showCard(card, holder, drawer, { keepScroll = false } = {}) {
    views.set(drawer, { card });
    const scroll = drawer.body.scrollTop;
    const pan = `•••• ${card.last4}`;
    const interlace = card.issuer === 'Interlace';
    const topups = orders.filter((o) => o.kind === 'deposit' && o.cardId === card.id);
    const balanceBox = el('div', { className: 'co-boxes' }, [
      el('div', { className: 'co-box' }, [el('p', { className: 'co-box__title', text: 'Available spend power' }), el('p', { className: 'co-box__main u-num', text: `${fmt.money(card.balance.available)} ${card.currency}` })]),
      el('div', { className: 'co-box' }, [el('p', { className: 'co-box__title', text: 'Ledger balance' }), el('p', { className: 'co-box__main u-num', text: `${fmt.money(card.balance.ledger)} ${card.currency}` })]),
    ]);
    const checked = el('span', { className: 't-meta', text: `Checked ${fmt.relative(card.balance.checkedAt, NOW)}` });
    const actions = [
      card.status === 'active' ? el('a', { className: 'btn btn--sm', attrs: { href: `card-orders.html?new=1&card=${encodeURIComponent(card.id)}` } }, [iconEl('plus'), 'Fund via crypto']) : null,
      canReveal(card) ? btn(card.status === 'on_hold' ? 'Unfreeze card' : 'Freeze card', { size: 'sm', iconName: 'snowflake', attrs: { disabled: !!card.pending }, onClick: () => requestCardStatus(card, holder, () => rerender(holder, drawer)) }) : null,
      !interlace && card.status === 'active' ? btn('Change PIN', { size: 'sm', iconName: 'key', onClick: () => changePin(card) }) : null,
    ].filter(Boolean);
    drawer.setTitle(`${card.issuer} card ${pan}`);
    drawer.setSubtitle(`${holder.name} · ${card.product}`);
    drawer.setBody([
      el('div', { className: 'co-tags' }, [cardBadge(card), Portal.badge('draft', fmt.humanize(card.type)), Portal.badge('draft', card.currency)]),
      card.status === 'not_activated' ? el('div', { className: 'note note--warning' }, [iconEl('clock'), el('span', { text: 'Being prepared: the card exists but is not usable yet. Reveal, freeze and top-ups open once it is active.' })]) : null,
      card.status === 'closed' ? el('div', { className: 'note' }, [iconEl('info'), el('span', { text: 'This card is closed for good.' })]) : null,
      section('Card details', [revealBox(card)]),
      section('Balance', [balanceBox, el('div', { className: 'co-step__row' }, [btn('Check balance', { size: 'sm', iconName: 'rotate', onClick: async (e) => {
        e.currentTarget.setAttribute('aria-busy', 'true');
        await Portal.request(null, { delay: 600 });
        e.currentTarget.removeAttribute('aria-busy');
        checked.textContent = 'Checked just now';
      } }), checked])]),
      actions.length ? section('Actions', [el('div', { className: 'ch-actions' }, actions)]) : null,
      interlace ? el('div', { className: 'note' }, [iconEl('info'), el('div', {}, [el('b', { text: 'Good to know' }), el('ul', { className: 'ch-list' }, [
        el('li', { text: 'Interlace cards have no PIN, so there is nothing to change here.' }),
        el('li', { text: 'Top-ups are paid in USDT on TRON or BNB Smart Chain (BSC) only, in whole cents.' }),
        el('li', { text: 'Reveal and freeze work while the card is Active or Frozen.' }),
      ])])]) : null,
      section('Lifecycle', [kv([
        ['State', cardBadge(card)],
        card.freezeReason && card.status === 'on_hold' ? ['Frozen because', fmt.humanize(card.freezeReason)] : null,
        ['Card ID', Portal.copyable(card.id)],
        ['Issuer', issuerLabel(card.issuer)],
      ])]),
      section(`Top-ups onto this card · ${topups.length}`, [smallTable([['Date'], ['Requested', true], ['Credited', true], ['Status'], ['Note']],
        topups.map((o) => [fmt.date(o.created), `${o.amount} ${o.amountCurrency}`, o.fulfilment === 'delivered' ? `${o.credited} ${o.amountCurrency}` : '—', Portal.badge(...chipOf(o)), o.remark || '—']), 'No top-ups yet.')]),
      section('Transactions', [smallTable([['Date'], ['Merchant'], ['Amount', true], ['Status']],
        card.transactions.map((t) => [fmt.dateTime(t.time), t.merchant, `${fmt.money(t.amount)} ${t.currency}`, Portal.badge(t.status === 'settled' ? 'paid' : t.status === 'declined' ? 'failed' : 'pending', fmt.humanize(t.status))]), 'No transactions yet.')],
      btn('Refresh', { size: 'sm', variant: 'ghost', iconName: 'rotate', onClick: async (e) => { e.currentTarget.setAttribute('aria-busy', 'true'); await Portal.request(card.transactions, { delay: 500 }); e.currentTarget.removeAttribute('aria-busy'); Portal.toast('Transactions refreshed'); } })),
    ]);
    if (keepScroll) drawer.body.scrollTop = scroll;
    drawer.setFooter([btn('Back to profile', { iconName: 'chevron-left', onClick: () => showDetail(holder, drawer) }), el('span', { className: 'toolbar__spacer' }), btn('Close', { attrs: { 'data-dialog-close': '' } })]);
  }

  /* Add cardholder drawer --------------------------------------------------------------- */
  function ageOn(dob, now) {
    const birth = new Date(`${dob}T00:00:00Z`);
    const today = new Date(now);
    let age = today.getUTCFullYear() - birth.getUTCFullYear();
    if (today.getUTCMonth() < birth.getUTCMonth() || (today.getUTCMonth() === birth.getUTCMonth() && today.getUTCDate() < birth.getUTCDate())) age -= 1;
    return age;
  }

  function addCardholder() {
    const maxDob = new Date(NOW).toISOString().slice(0, 10);
    const input = (id, attrs = {}) => el('input', { className: 'input', attrs: { id, type: 'text', maxlength: '40', autocomplete: 'off', ...attrs } });
    const select = (id, options) => el('select', { className: 'select select--block', attrs: { id } }, options.map(([value, text]) => el('option', { text, attrs: { value } })));
    const startIssuer = filters.issuer && issuerOf(filters.issuer).status === 'connected' ? filters.issuer : issuers.find((i) => i.status === 'connected').name;

    const f = {
      issuer: issuerSelect('ac-issuer', startIssuer),
      first: input('ac-first', { placeholder: 'Ava' }),
      last: input('ac-last', { placeholder: 'Haddad' }),
      email: input('ac-email', { type: 'email', maxlength: '254', inputmode: 'email', placeholder: 'ava.haddad@example.com' }),
      dob: el('input', { className: 'input', attrs: { id: 'ac-dob', type: 'date', max: maxDob, min: '1900-01-01' } }),
      gender: select('ac-gender', [['', 'Select'], ['0', 'Male'], ['1', 'Female'], ['2', 'Unspecified']]),
      nationality: countrySelect('ac-nationality'),
      birthCountry: countrySelect('ac-birth'),
      phone: phoneInput('ac-phone'),
      line1: input('ac-line1', { maxlength: '80', placeholder: '12 Marina Walk' }),
      line2: input('ac-line2', { maxlength: '80', placeholder: 'Apartment, floor (optional)' }),
      city: input('ac-city', { placeholder: 'Dubai' }),
      country: countrySelect('ac-country'),
      state: input('ac-state', { placeholder: 'Dubai' }),
      postal: input('ac-postal', { maxlength: String(MAX_POSTAL), placeholder: '00000' }),
    };
    const doc = documentFields('ac');
    const sentAs = el('p', { className: 'field__help', attrs: { 'aria-live': 'polite' } });
    const showSentAs = () => {
      const digitsOnly = f.phone.number.value.replace(/\D/g, '');
      sentAs.textContent = digitsOnly ? `Sent to the issuer as ${countryOf(f.phone.dial.value).dial}${digitsOnly}.` : 'Pick the country, then type the number without its code.';
    };
    showSentAs();
    f.phone.number.addEventListener('input', showSentAs);
    f.phone.dial.addEventListener('change', showSentAs);
    f.nationality.addEventListener('change', () => { if (!f.country.value) f.country.value = f.nationality.value; if (!f.birthCountry.value) f.birthCountry.value = f.nationality.value; });
    f.country.addEventListener('change', () => { if (f.country.value && !f.phone.number.value) { f.phone.dial.value = f.country.value; showSentAs(); } });

    const group = (title, children) => el('fieldset', { className: 'form-section' }, [el('legend', { className: 'form-section__title', text: title }), el('div', { className: 'form-grid form-grid--2' }, children)]);
    const wide = (node) => el('div', { className: 'span-2' }, [node]);
    const issuerHelp = el('p', { className: 'field__help' });
    const syncIssuer = () => { issuerHelp.textContent = f.issuer.value === 'Interlace' ? `Interlace: first name, a space and last name together at most ${INTERLACE_MAX_NAME} characters; postal code at most ${MAX_POSTAL}.` : 'The issuer runs its own checks after you submit.'; };
    f.issuer.addEventListener('change', syncIssuer);
    syncIssuer();

    const drawer = Portal.drawer.open({ title: 'Add cardholder', subtitle: 'The issuer runs its checks after you submit' });
    drawer.setBody([
      group('Issuer', [wide(el('div', { className: 'field' }, [el('label', { className: 'field__label', text: 'Issuer', attrs: { for: 'ac-issuer' } }), f.issuer, issuerHelp]))]),
      group('Basic identity', [
        field('ac-first', 'First name', f.first),
        field('ac-last', 'Last name', f.last),
        wide(field('ac-email', 'Email', f.email)),
        field('ac-dob', 'Date of birth', f.dob, `Must be ${MIN_AGE} or older.`),
        field('ac-gender', 'Gender', f.gender),
      ]),
      group('Identity provenance', [
        field('ac-nationality', 'Nationality', f.nationality),
        field('ac-birth', 'Place of birth', f.birthCountry),
        wide(el('div', { className: 'field' }, [el('label', { className: 'field__label', text: 'Phone', attrs: { for: 'ac-phone' } }), f.phone.node, sentAs])),
      ]),
      group('Residential address', [
        wide(field('ac-line1', 'Address line 1', f.line1)),
        wide(field('ac-line2', 'Address line 2', f.line2)),
        field('ac-city', 'City', f.city),
        field('ac-country', 'Country of residence', f.country),
        field('ac-state', 'State / province', f.state),
        field('ac-postal', 'Postal code', f.postal),
      ]),
      group('Identity document', doc.nodes),
    ]);
    drawer.setFooter([
      btn('Cancel', { attrs: { 'data-dialog-close': '' } }),
      btn('Add cardholder', { variant: 'primary', onClick: () => submit() }),
    ], 'The enrolment starts as Pending');
    f.first.focus();

    function validate() {
      const age = f.dob.value ? ageOn(f.dob.value, NOW) : NaN;
      const interlace = f.issuer.value === 'Interlace';
      const required = (node, message) => [node, Portal.fieldError(node, node.value.trim() ? '' : message)];
      const fullName = `${f.first.value.trim()} ${f.last.value.trim()}`;
      const checks = [
        [f.issuer, Portal.fieldError(f.issuer, issuerOf(f.issuer.value)?.status === 'connected' ? '' : 'Select a connected issuer.')],
        [f.first, Portal.fieldError(f.first, NAME.test(f.first.value.trim()) ? '' : 'Enter a first name using letters only.')],
        [f.last, Portal.fieldError(f.last, !NAME.test(f.last.value.trim()) ? 'Enter a last name using letters only.'
          : interlace && fullName.length > INTERLACE_MAX_NAME ? `For Interlace, first and last name together may be at most ${INTERLACE_MAX_NAME} characters (now ${fullName.length}).` : '')],
        [f.email, Portal.fieldError(f.email, !EMAIL.test(f.email.value.trim()) ? 'Enter a valid email address.'
          : cardholders.some((h) => h.email === f.email.value.trim().toLowerCase()) ? 'A cardholder with this email already exists.' : '')],
        [f.dob, Portal.fieldError(f.dob, !f.dob.value || Number.isNaN(age) || age > 120 ? 'Enter a date of birth.' : age < MIN_AGE ? `Cardholders must be ${MIN_AGE} or older.` : '')],
        required(f.gender, 'Select a gender.'),
        required(f.nationality, 'Select a nationality.'),
        required(f.birthCountry, 'Select the country of birth.'),
        [f.phone.number, Portal.fieldError(f.phone.number, PHONE.test(f.phone.number.value.trim()) ? '' : 'Enter 6 to 15 digits, without the country code.')],
        required(f.line1, 'Enter the street address.'),
        required(f.city, 'Enter a city.'),
        required(f.country, 'Select a country.'),
        [f.postal, Portal.fieldError(f.postal, !f.postal.value.trim() ? 'Enter a postal code.' : f.postal.value.trim().length > MAX_POSTAL ? `At most ${MAX_POSTAL} characters.` : '')],
        ...doc.validate(),
      ];
      const firstInvalid = checks.find(([, ok]) => !ok)?.[0];
      firstInvalid?.focus();
      return !firstInvalid;
    }

    async function submit() {
      if (!validate()) return;
      const button = drawer.el.querySelector('.drawer__foot .btn--primary');
      button.setAttribute('aria-busy', 'true');
      const id = `ch_${Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, '0')).join('')}`;
      const v = (node) => node.value.trim();
      const issuer = f.issuer.value;
      const holder = {
        id, first: v(f.first), last: v(f.last), name: `${v(f.first)} ${v(f.last)}`,
        email: v(f.email).toLowerCase(), phone: f.phone.value(), country: f.country.value,
        dob: f.dob.value, gender: Number(f.gender.value), nationality: f.nationality.value, birthCountry: f.birthCountry.value,
        address: { line1: v(f.line1), line2: v(f.line2), city: v(f.city), state: v(f.state), postal: v(f.postal), country: f.country.value },
        issuer, created: nowIso(),
        enrolments: [{ issuer, providerKey: issuerOf(issuer).providerKey, status: 'PENDING', reason: null, message: null, created: nowIso() }],
        events: [
          { title: 'Cardholder created', desc: `Added from Portal by pocket@pocket.com · ${doc.f.type.value} sent with the application`, time: nowIso(), tone: '' },
          { title: 'Pending', desc: 'cardholder.status_updated · PENDING', time: nowIso(), tone: 'warning' },
        ],
      };
      await Portal.request(holder, { delay: 500 });
      cardholders.unshift(holder);
      drawer.close();
      apply();
      renderKpis();
      Portal.toast(`${holder.name} added. The enrolment is pending.`);
    }
  }

  $('[data-add-cardholder]').addEventListener('click', addCardholder);

  /* Search palette entries + deep link to a cardholder ------------------------------------ */
  Portal.searchIndex = cardholders.slice(0, 40).map((h) => ({ label: h.name, hint: `${h.email} · ${h.issuer}`, run: () => openCardholder(h) }));
  const deepLink = params.get('cardholder');
  if (deepLink) {
    const target = cardholders.find((h) => h.id === deepLink);
    // ?card=<cardId> (from a Card program ledger) goes straight to that card's view.
    const card = target && cards.find((c) => c.id === params.get('card') && c.cardholderId === target.id);
    if (target) window.setTimeout(() => { const drawer = openCardholder(target); if (card) showCard(card, target, drawer); }, 400);
  } else if (params.get('new') === '1') {
    // ?new=1 (from "Onboard cardholder"); ?issuer= preselects the issuer.
    window.setTimeout(addCardholder, 400);
  }
})();
