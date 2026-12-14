/*
 * Cardholders: KPI strip + filterable list of people in the card program (issuer is a filter, not a page).
 * Row drawer: profile, KYC timeline (cardholder.status_updated), cards with a freeze switch, order card,
 * edit details and suspend. "Add cardholder" drawer validates and creates a KYC-pending row.
 * URL filters (?issuer=Axys&kyc=pending&q=…) let Issuers and other pages deep-link here.
 */
(function () {
  'use strict';

  const Portal = window.Portal;
  const { el, btn, iconEl, fmt } = Portal;
  const { NOW, issuerMark, stateOf, issuers, cardholders, cards, orders } = Portal.data.cards;
  const { countries } = Portal;
  const $ = (s, scope = document) => scope.querySelector(s);

  const ISSUER_NAMES = issuers.map((i) => i.name);
  const NAME = /^[\p{L}][\p{L}' -]{0,39}$/u;
  const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i;
  const PHONE = /^[0-9 ]{6,15}$/;
  const MIN_AGE = 18;

  const filters = { q: '', kyc: 'all', issuer: '' };
  const params = new URLSearchParams(window.location.search);
  if (ISSUER_NAMES.includes(params.get('issuer'))) filters.issuer = params.get('issuer');
  if (['verified', 'pending', 'rejected'].includes(params.get('kyc'))) filters.kyc = params.get('kyc');
  if (params.get('q')) filters.q = params.get('q').slice(0, 80);

  const issuerOf = (name) => issuers.find((i) => i.name === name);
  const countryOf = (code) => countries.find((c) => c.code === code);
  const dialOf = (phone) => countries.find((c) => phone.startsWith(`${c.dial} `));

  /* Flags, phone numbers and card networks ------------------------------------------------ */
  /** Flag + text; the flag is decorative because the text already names the country. */
  function withFlag(code, text) {
    const flag = Portal.flag(code);
    flag.setAttribute('aria-hidden', 'true');
    return el('span', { className: 'with-flag' }, [flag, text]);
  }
  const countryLabel = (code) => withFlag(code, countryOf(code)?.name || code);
  const phoneLabel = (phone) => (dialOf(phone) ? withFlag(dialOf(phone).code, phone) : phone);
  const issuerLabel = (issuer, text = issuer) => issuerMark(issuer, { text });
  const countryName = (code) => countryOf(code)?.name || code;
  const addressLine = (a) => [a.line1, a.line2, a.city, a.state, a.postal, countryName(a.country)].filter(Boolean).join(', ');

  /** Searchable dial-code select (flag + code, country name as hint) beside the local number. */
  function phoneInput(id, phone = '', fallback = 'AE') {
    const current = dialOf(phone);
    const dial = el('select', { className: 'select', attrs: { id: `${id}-dial`, 'aria-label': 'Phone country code' } }, Portal.countryOptions({ dial: true, selected: current?.code || fallback }));
    const number = el('input', { className: 'input', attrs: { id, type: 'tel', maxlength: '15', inputmode: 'tel', autocomplete: 'off', placeholder: '50 123 4567', value: current ? phone.slice(current.dial.length + 1) : phone } });
    return { dial, number, node: el('div', { className: 'phone-row' }, [dial, number]), value: () => `${countryOf(dial.value).dial} ${number.value.trim()}` };
  }

  /** Searchable country select: flag and name in every option. */
  const countrySelect = (id, selected = '') => el('select', { className: 'select select--block', attrs: { id } }, Portal.countryOptions({ selected, placeholder: 'Select a country' }));

  /** Issuer select: each option shows the issuer's own logo. */
  const issuerSelect = (id, selected = '') => el('select', { className: 'select select--block', attrs: { id } }, issuers.map((i) => el('option', {
    text: i.status === 'connected' ? `${i.name} · ${i.program}` : `${i.name} (needs Cards scope)`,
    attrs: { value: i.name, disabled: i.status !== 'connected', selected: i.name === selected, 'data-img': i.logo },
  })));
  const cardsOf = (holder) => cards.filter((c) => c.cardholderId === holder.id);
  // Sample photos exist for the seeded cardholders only; people added in this session show initials.
  const PHOTO_IDS = new Set(cardholders.map((h) => h.id));
  const avatarOf = (holder, size) => Portal.avatar({ src: PHOTO_IDS.has(holder.id) ? `assets/avatars/${holder.id}.svg` : null, name: holder.name, size });
  const nowIso = () => new Date(NOW).toISOString();

  /* KPIs ---------------------------------------------------------------------- */
  function renderKpis() {
    const total = cardholders.length;
    const count = (kyc) => cardholders.filter((h) => h.kyc === kyc).length;
    const active = cards.filter((c) => c.status === 'active').length;
    const set = (key, value, meta) => { $(`[data-kpi="${key}"]`).textContent = fmt.count(value); $(`[data-kpi-meta="${key}"]`).textContent = meta; };
    set('total', total, `${issuers.filter((i) => i.status === 'connected').length} issuers connected`);
    set('verified', count('verified'), `${Math.round((count('verified') / Math.max(1, total)) * 100)}% of cardholders`);
    set('pending', count('pending'), 'Waiting on issuer review');
    set('cards', active, `${cards.length - active} frozen`);
  }

  Portal.lazy.register('cardholder-kpis', { fetch: () => Portal.request(cardholders), render: renderKpis });

  /* Table --------------------------------------------------------------------------- */
  function emptyState() {
    if (filters.issuer && issuerOf(filters.issuer).status === 'needs_scope') {
      return {
        icon: 'lock', title: `${filters.issuer} needs the Cards scope`,
        text: 'Portal cannot read cardholders from this issuer until its API key has the CARDS scope.',
        action: el('a', { className: 'btn btn--primary', attrs: { href: 'api-keys.html?scope=cards' } }, [iconEl('key'), 'Create key with Cards scope']),
      };
    }
    return { icon: 'search', title: 'No cardholders match these filters', text: 'Try another issuer or clear the filters.', action: btn('Clear filters', { onClick: clearFilters }) };
  }

  const table = Portal.dataTable($('[data-table]'), {
    pageSize: 12,
    onRowClick: openCardholder,
    rowLabel: (h) => `cardholder ${h.name}`,
    empty: emptyState(),
    columns: [
      { label: 'Cardholder', filter: { type: 'text', value: (h) => `${h.name} ${h.email} ${h.id}`, placeholder: 'Name, email or ID' }, render: (h) => el('span', { className: 'table__lead' }, [
        avatarOf(h),
        el('span', {}, [h.name, el('span', { className: 'cell-sub', text: h.email })]),
      ]) },
      { label: 'Country', filter: { type: 'options', value: (h) => h.country, label: (code) => countryOf(code)?.name || code }, render: (h) => countryLabel(h.country) },
      { label: 'Issuer', filter: { type: 'options', value: (h) => h.issuer }, render: (h) => issuerLabel(h.issuer) },
      { label: 'KYC', filter: { type: 'options', value: (h) => (h.status === 'suspended' ? 'suspended' : h.kyc) }, render: (h) => (h.status === 'suspended' ? Portal.badge('blocked', 'Suspended') : Portal.badge(h.kyc)) },
      { label: 'Cards', num: true, filter: { type: 'number', value: (h) => cardsOf(h).length }, render: (h) => fmt.count(cardsOf(h).length) },
      { label: 'Created', num: true, filter: { type: 'date', value: (h) => h.created }, render: (h) => el('span', { className: 'u-muted', text: fmt.date(h.created) }) },
    ],
  });

  function matches(h, { ignoreKyc = false } = {}) {
    const q = filters.q.trim().toLowerCase();
    return (!q || [h.id, h.name, h.email].some((v) => v.toLowerCase().includes(q)))
      && (ignoreKyc || filters.kyc === 'all' || h.kyc === filters.kyc)
      && (!filters.issuer || h.issuer === filters.issuer);
  }

  let lastEmptyKey = '';
  function apply() {
    const emptyKey = filters.issuer && issuerOf(filters.issuer).status === 'needs_scope' ? 'scope' : 'filters';
    if (emptyKey !== lastEmptyKey) { lastEmptyKey = emptyKey; table.setEmpty(emptyState()); }
    const base = cardholders.filter((h) => matches(h, { ignoreKyc: true }));
    document.querySelectorAll('[data-count]').forEach((node) => {
      const kyc = node.dataset.count;
      node.textContent = fmt.count(kyc === 'all' ? base.length : base.filter((h) => h.kyc === kyc).length);
    });
    table.setRows(base.filter((h) => filters.kyc === 'all' || h.kyc === filters.kyc));
    $('[data-clear]').hidden = !(filters.q || filters.kyc !== 'all' || filters.issuer);
  }

  function syncControls() {
    $('[data-filter="q"]').value = filters.q;
    $('[data-filter="issuer"]').value = filters.issuer;
    $('[data-filter="kyc"]').portalSelect?.(filters.kyc);
  }

  function clearFilters() {
    Object.assign(filters, { q: '', kyc: 'all', issuer: '' });
    syncControls();
    apply();
  }

  let searchTimer;
  $('[data-filter="q"]').addEventListener('input', (event) => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => { filters.q = event.target.value; apply(); }, 150);
  });
  $('[data-filter="issuer"]').addEventListener('change', (event) => { filters.issuer = event.target.value; apply(); });
  $('[data-filter="kyc"]').addEventListener('segmented:change', (event) => { filters.kyc = event.detail.value; apply(); });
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

  /* Cardholder drawer ------------------------------------------------------------------ */
  function cardRow(card, holder, drawer) {
    const pan = `•••• ${card.last4}`;
    const toggle = el('button', {
      className: 'switch',
      attrs: { type: 'button', role: 'switch', 'aria-checked': String(card.status === 'active'), 'aria-label': `Card ${pan} active` },
      on: { click: () => toggleFreeze(card, holder, drawer) },
    });
    return el('li', { className: 'rows__item' }, [
      el('span', { className: 'table__lead' }, [
        issuerMark(card.issuer),
        el('span', { className: 'rows__main' }, [
          el('span', { className: 'card-row__pan', text: pan }),
          el('span', { className: 'rows__sub', text: `${fmt.humanize(card.type)} · ${card.currency} · limit ${fmt.money(card.limit)} ${card.currency}` }),
        ]),
      ]),
      el('span', { className: 'rows__meta' }, [
        card.status === 'active' ? el('a', { className: 'btn btn--ghost btn--sm', attrs: { href: `card-orders.html?new=1&card=${encodeURIComponent(card.id)}`, 'aria-label': `Top up card ${pan}` } }, [iconEl('plus'), 'Top up']) : null,
        Portal.badge(card.status), el('span', { className: 'card-row__switch' }, [toggle]),
      ]),
    ]);
  }

  async function toggleFreeze(card, holder, drawer) {
    const pan = `•••• ${card.last4}`;
    if (card.status === 'active') {
      const ok = await Portal.confirm({
        title: `Freeze card ${pan}?`, confirmLabel: 'Freeze card', cancelLabel: 'Keep active',
        message: 'New purchases are declined while the card is frozen. You can unfreeze it at any time.',
        details: [['Cardholder', holder.name], ['Issuer', card.issuer], ['Card', `${fmt.humanize(card.type)} ${pan}`]],
      });
      if (!ok) return;
      card.status = 'frozen';
      Portal.toast(`Card ${pan} frozen`, { icon: 'snowflake' });
    } else {
      card.status = 'active';
      Portal.toast(`Card ${pan} unfrozen`);
    }
    drawer.setBody(detailBody(holder, drawer));
    renderKpis();
  }

  function cardsSection(holder, drawer) {
    const list = cardsOf(holder);
    const order = holder.kyc === 'verified' && holder.status !== 'suspended'
      ? el('a', { className: 'btn btn--sm', attrs: { href: `card-orders.html?new=1&cardholder=${encodeURIComponent(holder.id)}` } }, [iconEl('plus'), 'Order card'])
      : null;
    const content = list.length
      ? el('ul', { className: 'rows' }, list.map((c) => cardRow(c, holder, drawer)))
      : el('div', { className: 'empty' }, [
        el('span', { className: 'empty__icon' }, [iconEl('cards')]),
        el('p', { className: 'empty__title', text: 'No cards yet' }),
        el('p', { className: 'empty__text', text: holder.kyc === 'verified' ? 'Order a virtual or physical card for this cardholder.' : 'Cards can be ordered once KYC is verified.' }),
      ]);
    return section('Cards', [content], order);
  }

  /** GET /cards/orders?cardholderPublicId=… : this person's new cards and top-ups. */
  function ordersSection(holder) {
    const list = orders.filter((o) => o.cardholderId === holder.id);
    const STATE = { needs_attention: 'Needs attention', awaiting_payment: 'Awaiting payment', in_progress: 'In progress', completed: 'Completed', cancelled: 'Cancelled' };
    const all = el('a', { className: 'btn btn--ghost btn--sm', attrs: { href: `card-orders.html?state=all&q=${encodeURIComponent(holder.email)}` } }, ['All orders', iconEl('arrow-right')]);
    if (!list.length) return section('Card orders', [el('p', { className: 't-meta', text: 'No orders yet.' })]);
    return section(`Card orders · ${list.length}`, [el('ul', { className: 'rows' }, list.slice(0, 5).map((o) => el('li', { className: 'rows__item' }, [
      el('a', { className: 'rows__main inline-link', attrs: { href: `card-orders.html?order=${encodeURIComponent(o.id)}` } }, [
        el('span', { text: `${o.kind === 'top_up' ? 'Top-up' : 'New card'} · ${o.amount} ${o.amountCurrency}` }),
        el('span', { className: 'rows__sub', text: `${o.owed} USDT · ${o.paymentSource === 'partner_balance' ? 'Balance' : o.network} · ${fmt.date(o.created)}` }),
      ]),
      Portal.badge(stateOf(o) === 'completed' ? 'delivered' : stateOf(o), stateOf(o) === 'completed' ? 'Delivered' : STATE[stateOf(o)]),
    ])))], all);
  }

  function detailBody(holder, drawer) {
    return [
      holder.status === 'suspended' ? el('div', { className: 'note note--danger' }, [iconEl('lock'), el('span', { text: 'This cardholder is suspended. Their cards decline every purchase.' })]) : null,
      holder.kyc === 'rejected' ? el('div', { className: 'note note--danger' }, [iconEl('x-circle'), el('span', {}, [el('b', { text: 'KYC rejected: ' }), 'the issuer could not verify the identity document. Ask the cardholder to resubmit.'])]) : null,
      section('Profile', [kv([
        ['Cardholder ID', Portal.copyable(holder.id)],
        ['Email', Portal.copyable(holder.email, { mono: false, label: 'Copy email' })],
        ['Phone', phoneLabel(holder.phone)],
        holder.dob ? ['Date of birth', fmt.date(`${holder.dob}T00:00:00Z`)] : null,
        ['Issuer', issuerLabel(holder.issuer, `${holder.issuer} · ${issuerOf(holder.issuer).program}`)],
        ['Created', fmt.dateTime(holder.created)],
      ])]),
      holder.enrolments?.length ? section('Enrolments', [el('ul', { className: 'rows' }, holder.enrolments.map((e) => el('li', { className: 'rows__item' }, [
        el('span', { className: 'table__lead' }, [issuerMark(e.issuer), el('span', { className: 'rows__main' }, [
          el('span', { text: e.issuer }),
          el('span', { className: 'rows__sub', text: e.message ? `${e.reason} · ${e.message}` : `Sent ${fmt.dateTime(e.created)}` }),
        ])]),
        Portal.badge(e.status),
      ])))]) : null,
      holder.nationality ? section('Identity provenance', [kv([
        ['Nationality', countryLabel(holder.nationality)],
        ['Place of birth', countryLabel(holder.birthCountry)],
        ['Gender', fmt.humanize(holder.gender)],
        ['Calling code', dialOf(holder.phone) ? withFlag(dialOf(holder.phone).code, `${dialOf(holder.phone).dial} · ${dialOf(holder.phone).code}`) : '—'],
        ['Cell number', el('span', { className: 'u-mono', text: dialOf(holder.phone) ? holder.phone.slice(dialOf(holder.phone).dial.length + 1).replace(/\s/g, '') : holder.phone })],
      ])]) : null,
      holder.address ? section('Residential address', [kv([
        ['Address', [holder.address.line1, holder.address.line2].filter(Boolean).join(', ')],
        ['City', [holder.address.city, holder.address.state].filter(Boolean).join(', ')],
        ['Postal code', holder.address.postal],
        ['Country', countryLabel(holder.address.country)],
      ])]) : null,
      section('KYC', [timeline(holder.events)], el('a', { className: 'btn btn--ghost btn--sm', attrs: { href: 'webhooks.html' } }, ['Webhooks', iconEl('arrow-right')])),
      cardsSection(holder, drawer),
      ordersSection(holder),
    ];
  }

  function footerFor(holder, drawer) {
    const menu = Portal.menu.button(() => [
      { label: 'Edit details', icon: 'edit', description: 'Change email or phone', onSelect: () => editForm(holder, drawer) },
      'separator',
      { label: 'Suspend cardholder', icon: 'lock', tone: 'danger', description: 'Decline all purchases on every card', disabled: holder.status === 'suspended', onSelect: () => suspend(holder, drawer) },
    ]);
    return [menu, el('span', { className: 'toolbar__spacer' }), btn('Close', { attrs: { 'data-dialog-close': '' } })];
  }

  function showDetail(holder, drawer) {
    drawer.setTitle(holder.name);
    drawer.setBody(detailBody(holder, drawer));
    drawer.setFooter(footerFor(holder, drawer));
  }

  function openCardholder(holder) {
    const drawer = Portal.drawer.open({ title: holder.name, subtitle: `${holder.email} · ${holder.issuer}`, leading: avatarOf(holder, 'lg') });
    showDetail(holder, drawer);
  }

  async function suspend(holder, drawer) {
    const ok = await Portal.confirm({
      title: `Suspend ${holder.name}?`, tone: 'danger', confirmLabel: 'Suspend cardholder', cancelLabel: 'Keep active',
      message: 'Every card for this cardholder declines purchases until the issuer reinstates them.',
      details: [['Cardholder ID', holder.id], ['Issuer', holder.issuer], ['Cards affected', String(cardsOf(holder).length)]],
    });
    if (!ok) return;
    holder.status = 'suspended';
    cardsOf(holder).forEach((c) => { c.status = 'frozen'; });
    holder.events.push({ title: 'Cardholder suspended', desc: 'cardholder.status_updated · suspended from Portal by pocket@pocket.com', time: nowIso(), tone: 'danger' });
    showDetail(holder, drawer);
    apply();
    renderKpis();
    Portal.toast(`${holder.name} suspended`, { icon: 'lock' });
  }

  function editForm(holder, drawer) {
    const email = el('input', { className: 'input', attrs: { id: 'ed-email', type: 'email', value: holder.email, maxlength: '254', inputmode: 'email', autocomplete: 'off', placeholder: 'ava.haddad@example.com' } });
    const phone = phoneInput('ed-phone', holder.phone);
    drawer.setTitle(`Edit ${holder.name}`);
    drawer.setBody([
      el('p', { className: 't-meta', text: `Name, date of birth and country come from KYC and can only change through ${holder.issuer}.` }),
      el('div', { className: 'form-grid' }, [field('ed-email', 'Email', email), field('ed-phone', 'Phone', phone.node, 'Choose the country code, then enter the number without it.')]),
    ]);
    drawer.setFooter([
      btn('Back', { onClick: () => showDetail(holder, drawer) }),
      btn('Save changes', { variant: 'primary', onClick: () => {
        const okEmail = Portal.fieldError(email, EMAIL.test(email.value.trim()) ? '' : 'Enter a valid email address.');
        const okPhone = Portal.fieldError(phone.number, PHONE.test(phone.number.value.trim()) ? '' : 'Enter 6 to 15 digits, without the country code.');
        if (!okEmail || !okPhone) return;
        holder.email = email.value.trim().toLowerCase();
        holder.phone = phone.value();
        showDetail(holder, drawer);
        apply();
        Portal.toast('Cardholder details saved');
      } }),
    ]);
    email.focus();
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
      gender: select('ac-gender', [['', 'Select'], ['male', 'Male'], ['female', 'Female']]),
      nationality: countrySelect('ac-nationality'),
      birthCountry: countrySelect('ac-birth'),
      phone: phoneInput('ac-phone'),
      line1: input('ac-line1', { maxlength: '80', placeholder: '12 Marina Walk' }),
      line2: input('ac-line2', { maxlength: '80', placeholder: 'Apartment, floor (optional)' }),
      city: input('ac-city', { placeholder: 'Dubai' }),
      country: countrySelect('ac-country'),
      state: input('ac-state', { placeholder: 'Dubai' }),
      postal: input('ac-postal', { maxlength: '15', placeholder: '00000' }),
    };
    const sentAs = el('p', { className: 'field__help', attrs: { 'aria-live': 'polite' } });
    const showSentAs = () => {
      const digitsOnly = f.phone.number.value.replace(/\D/g, '');
      sentAs.textContent = digitsOnly ? `Sent to the issuer as ${countryOf(f.phone.dial.value).dial}${digitsOnly}.` : 'Pick the country, then type the number without its code.';
    };
    showSentAs();
    f.phone.number.addEventListener('input', showSentAs);
    f.phone.dial.addEventListener('change', showSentAs);
    // Residence usually matches nationality and phone country: fill the ones still empty.
    f.nationality.addEventListener('change', () => { if (!f.country.value) f.country.value = f.nationality.value; if (!f.birthCountry.value) f.birthCountry.value = f.nationality.value; });
    f.country.addEventListener('change', () => { if (f.country.value && !f.phone.number.value) { f.phone.dial.value = f.country.value; showSentAs(); } });

    const group = (title, children) => el('fieldset', { className: 'form-section' }, [el('legend', { className: 'form-section__title', text: title }), el('div', { className: 'form-grid form-grid--2' }, children)]);
    const wide = (node) => el('div', { className: 'span-2' }, [node]);

    const drawer = Portal.drawer.open({ title: 'Add cardholder', subtitle: 'The issuer runs KYC after you submit' });
    drawer.setBody([
      group('Issuer', [wide(field('ac-issuer', 'Issuer', f.issuer, 'Interlace is unavailable until its API key has the CARDS scope.'))]),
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
    ]);
    drawer.setFooter([
      btn('Cancel', { attrs: { 'data-dialog-close': '' } }),
      btn('Add cardholder', { variant: 'primary', onClick: () => submit() }),
    ], 'KYC starts as pending');
    f.first.focus();

    function validate() {
      const age = f.dob.value ? ageOn(f.dob.value, NOW) : NaN;
      const required = (node, message) => [node, Portal.fieldError(node, node.value.trim() ? '' : message)];
      const checks = [
        [f.issuer, Portal.fieldError(f.issuer, issuerOf(f.issuer.value)?.status === 'connected' ? '' : 'Select a connected issuer.')],
        [f.first, Portal.fieldError(f.first, NAME.test(f.first.value.trim()) ? '' : 'Enter a first name using letters only.')],
        [f.last, Portal.fieldError(f.last, NAME.test(f.last.value.trim()) ? '' : 'Enter a last name using letters only.')],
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
        required(f.postal, 'Enter a postal code.'),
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
      const holder = {
        id, first: v(f.first), last: v(f.last), name: `${v(f.first)} ${v(f.last)}`,
        email: v(f.email).toLowerCase(), phone: f.phone.value(), country: f.country.value,
        dob: f.dob.value, gender: f.gender.value, nationality: f.nationality.value, birthCountry: f.birthCountry.value,
        address: { line1: v(f.line1), line2: v(f.line2), city: v(f.city), state: v(f.state), postal: v(f.postal), country: f.country.value },
        issuer: f.issuer.value, kyc: 'pending', status: 'active', created: nowIso(),
        events: [
          { title: 'Cardholder created', desc: 'Added from Portal by pocket@pocket.com', time: nowIso(), tone: '' },
          { title: 'KYC pending', desc: 'cardholder.status_updated · waiting for document review', time: nowIso(), tone: 'warning' },
        ],
      };
      await Portal.request(holder, { delay: 500 });
      cardholders.unshift(holder);
      drawer.close();
      apply();
      renderKpis();
      Portal.toast(`${holder.name} added. KYC is pending.`);
    }
  }

  $('[data-add-cardholder]').addEventListener('click', addCardholder);

  /* Search palette entries + deep link to a cardholder ------------------------------------ */
  Portal.searchIndex = cardholders.slice(0, 40).map((h) => ({ label: h.name, hint: `${h.email} · ${h.issuer}`, run: () => openCardholder(h) }));
  const deepLink = params.get('cardholder');
  if (deepLink) {
    const target = cardholders.find((h) => h.id === deepLink);
    if (target) window.setTimeout(() => openCardholder(target), 400);
  }
})();
