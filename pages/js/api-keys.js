/*
 * API keys: Live/Test filtered key list with scopes, offering restrictions, created and last-used dates.
 * Create key drawer (optional label, environment, scopes, offerings, IP allowlist) → reveal-once secret dialog.
 * Each row has one overflow menu: rename, edit offerings, rotate secret (24 h overlap, reveal once) and revoke.
 * Real backend: label, scopes (PAYMENTS, CARDS, REFUNDS, WIDGET), allowedOfferings, revoke. Test/Live environments,
 * IP allowlist, rename and rotate are design proposals (docs/API.md §15.2). Unlabelled keys show their key ID.
 * Secrets are generated with crypto.getRandomValues, never stored, never put in the URL or the DOM after Done.
 * ?scope=cards opens the create drawer with the Cards scope preselected (linked from the card pages).
 */
(function () {
  'use strict';

  const Portal = window.Portal;
  const { el, btn, iconEl, fmt } = Portal;
  const keys = Portal.data.apiKeys;
  const OFFERINGS = Portal.data.offerings;
  const keyName = (k) => k.label || 'Unlabeled key';
  const MAX_OFFERINGS = 50;
  const NOT_ENFORCED = 'Records intent. The payment routes do not yet enforce this list; a limited key still reaches everything your account is granted today.';
  const NOW = Date.UTC(2026, 10, 27, 12);
  const $ = (s, scope = document) => scope.querySelector(s);

  const SCOPES = [
    { id: 'payments', label: 'Payments API', desc: 'Create and read pay-ins, payouts and cancellations.' },
    { id: 'cards', label: 'Cards API', desc: 'Manage cardholders, cards and card orders with Axys, Hypercard and Interlace.' },
    { id: 'refunds', label: 'Refunds API', desc: 'Refund payments. Not included in Payments.' },
    { id: 'widget', label: 'Widget API', desc: 'Open hosted checkouts and on-ramp sessions from your server (POST /widget/sessions).' },
  ];
  const SCOPE_LABEL = Object.fromEntries(SCOPES.map((s) => [s.id, s.label]));
  const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  const SECRET_LENGTH = 40;
  const NAME_MAX = 100;
  const IP_PATTERN = /^((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\/(3[0-2]|[12]?\d))?$/;

  const filters = { env: 'live', q: '' };
  const params = new URLSearchParams(window.location.search);

  /* Secrets and masking ---------------------------------------------------------------- */
  /** Unbiased random string from ALPHABET using crypto.getRandomValues (rejection sampling). */
  function randomString(length, alphabet = ALPHABET) {
    const limit = 256 - (256 % alphabet.length);
    let out = '';
    while (out.length < length) {
      const bytes = crypto.getRandomValues(new Uint8Array(length));
      bytes.forEach((b) => { if (b < limit && out.length < length) out += alphabet[b % alphabet.length]; });
    }
    return out;
  }
  const newKeyId = (env) => `pk_${env}_${randomString(12, '0123456789abcdef')}`;
  const maskId = (id) => `${id.slice(0, id.lastIndexOf('_') + 1)}…${id.slice(-4)}`;

  /** Masked key ID with a copy button that copies the key ID (never the secret). */
  function keyIdCell(id) {
    const button = el('button', { className: 'copy__btn', attrs: { type: 'button', 'data-copy': id, 'aria-label': `Copy key ID ${id}` } }, [iconEl('copy', 'icon-copy'), iconEl('check', 'icon-check')]);
    return el('span', { className: 'copy' }, [el('span', { className: 'u-mono', text: maskId(id), attrs: { title: id } }), button]);
  }

  /* Small dialogs (reveal once, rename) ----------------------------------------------------- */
  function openDialog({ title, body, footer, locked = () => false }) {
    const titleId = `dlg-${randomString(6, 'abcdefghij')}`;
    const dialog = el('dialog', { className: 'dialog', attrs: { 'aria-labelledby': titleId } }, [
      el('div', { className: 'dialog__head' }, [el('h2', { className: 'dialog__title', text: title, attrs: { id: titleId } })]),
      el('div', { className: 'dialog__body' }, body),
      el('div', { className: 'dialog__foot' }, footer),
    ]);
    // Esc and backdrop clicks are ignored while locked (the secret has not been acknowledged yet).
    const guard = (event) => {
      if (event.target !== dialog || !locked()) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      Portal.toast('Confirm you have stored the secret first', { icon: 'alert' });
    };
    window.addEventListener('cancel', guard, true);
    dialog.addEventListener('click', guard);
    dialog.addEventListener('close', () => { window.removeEventListener('cancel', guard, true); dialog.remove(); });
    document.body.appendChild(dialog);
    Portal.dialog.open(dialog);
    return dialog;
  }

  /** Shows a full secret once. Done stays disabled until the user confirms they stored it. */
  function revealSecret({ title, intro, secret }) {
    const field = el('input', { className: 'input input--mono', attrs: { id: 'reveal-secret', readonly: true, value: secret, autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Secret key' } });
    // Shared copy button and animation; the toast never echoes the secret.
    const copy = el('button', {
      className: 'copy__btn', attrs: { type: 'button', 'data-copy': secret, 'data-copy-toast': 'Secret copied to the clipboard', 'aria-label': 'Copy secret key' },
    }, [iconEl('copy', 'icon-copy'), iconEl('check', 'icon-check')]);
    const ack = el('input', { attrs: { type: 'checkbox', id: 'reveal-ack' } });
    const done = btn('Done', { variant: 'primary', attrs: { disabled: true }, onClick: () => Portal.dialog.close(dialog) });
    ack.addEventListener('change', () => { done.disabled = !ack.checked; });
    const dialog = openDialog({
      title,
      locked: () => !ack.checked,
      body: [el('div', { className: 'stack--tight' }, [
        el('p', { text: intro }),
        el('div', { className: 'input-group input-group--trailing' }, [field, el('span', { className: 'input-group__action' }, [copy])]),
        el('p', { className: 'banner' }, [iconEl('alert'), el('span', { text: 'This secret will not be shown again. Store it in your secret manager now. If you lose it, rotate the key.' })]),
        el('label', { className: 'check' }, [ack, el('span', { text: 'I have copied this key' })]),
      ])],
      footer: [done],
    });
    dialog.addEventListener('close', () => { field.value = ''; copy.removeAttribute('data-copy'); });
    field.addEventListener('focus', () => field.select());
  }

  /* Table ------------------------------------------------------------------------------- */
  const table = Portal.dataTable($('[data-table]'), {
    pageSize: 10,
    rowLabel: (k) => `key ${keyName(k)}`,
    empty: { icon: 'key', title: 'No keys here yet', text: 'Create a key to call the API from your server. Start with a Test key.', action: btn('Create key', { variant: 'primary', iconName: 'plus', onClick: () => openCreate() }) },
    columns: [
      { label: 'Label', filter: { type: 'text', value: (k) => keyName(k), placeholder: 'e.g. Checkout server' }, render: (k) => el('span', {}, [k.label || el('span', { className: 'u-muted', text: 'Unlabeled key' }), k.ips.length ? el('span', { className: 'cell-sub', text: `${k.ips.length} allowed IP ${k.ips.length === 1 ? 'range' : 'ranges'}` }) : null]) },
      { label: 'Key ID', filter: { type: 'text', value: (k) => k.id }, render: (k) => keyIdCell(k.id) },
      { label: 'Scopes', render: (k) => Portal.chipList(k.scopes.map((s) => SCOPE_LABEL[s]), { max: 2, title: 'Scopes' }) },
      { label: 'Allowed offerings', render: (k) => offeringSummary(k.offerings) },
      { label: 'Created', filter: { type: 'date', value: (k) => k.created }, render: (k) => el('span', { className: 'u-muted', text: fmt.date(k.created) }) },
      { label: 'Last used', filter: { type: 'date', value: (k) => k.lastUsed }, render: (k) => el('span', { className: 'u-muted', text: k.lastUsed ? fmt.relative(k.lastUsed) : 'Never', attrs: { title: k.lastUsed ? `${fmt.dateTime(k.lastUsed)} UTC` : null } }) },
      { label: 'Status', filter: { type: 'options', value: (k) => k.status }, render: (k) => Portal.badge(k.status) },
      { label: 'Actions', className: 'cell-actions', render: rowMenu },
    ],
  });

  function rowMenu(k) {
    const trigger = Portal.menu.button([
      { label: 'Rename', icon: 'edit', description: 'Change the label your team sees', onSelect: () => renameKey(k) },
      { label: 'Edit allowed offerings', icon: 'filter', description: k.offerings.length ? `${k.offerings.length} allowed now` : 'Unlimited now', onSelect: () => editOfferings(k) },
      { label: 'Rotate secret', icon: 'rotate', description: 'Old secret works for 24 hours more', onSelect: () => rotateKey(k) },
      'separator',
      { label: 'Revoke', icon: 'trash', tone: 'danger', description: 'Requests fail immediately', onSelect: () => revokeKey(k) },
    ], `Actions for ${keyName(k)}`);
    if (k.status === 'revoked') trigger.disabled = true;
    return trigger;
  }

  function matches(k) {
    const q = filters.q.trim().toLowerCase();
    return !q || k.label.toLowerCase().includes(q) || k.id.toLowerCase().includes(q);
  }

  function apply() {
    const visible = keys.filter(matches);
    document.querySelectorAll('[data-count]').forEach((node) => { node.textContent = fmt.count(visible.filter((k) => k.env === node.dataset.count).length); });
    const rows = visible.filter((k) => k.env === filters.env).sort((a, b) => (a.status === 'revoked') - (b.status === 'revoked') || b.created.localeCompare(a.created));
    $('[data-active-count]').textContent = `${rows.filter((k) => k.status === 'active').length} active`;
    table.setRows(rows);
  }

  let searchTimer;
  $('[data-filter="q"]').addEventListener('input', (event) => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => { filters.q = event.target.value; apply(); }, 150);
  });
  $('[data-filter="env"]').addEventListener('segmented:change', (event) => { filters.env = event.detail.value; apply(); });

  Portal.lazy.register('keys', {
    fetch: () => Portal.request(keys),
    render: () => {
      filters.env = document.documentElement.dataset.env === 'test' ? 'test' : 'live';
      $('[data-filter="env"]').portalSelect?.(filters.env);
      apply();
    },
  });

  /* Allowed offerings (round 12) ----------------------------------------------------------
     A key is Unlimited (reaches everything the account is granted) or limited to a list of
     entries: a full offering ID, or a bare gateway key such as "CROSSMINT" (every Crossmint offering, also later
     ones). At most 50 entries. Unlimited is null on PATCH and omitted on create. The list records intent only:
     the payment routes do not enforce it yet. */
  const PROVIDERS = [...new Set(OFFERINGS.map((o) => o.split('.')[0]))].sort();

  const offeringLabel = (o) => (o.includes('.') ? o : `${o} (all)`);
  function offeringSummary(list) {
    if (!list.length) return Portal.chipList([{ text: 'Unlimited', title: 'Reaches every offering the account is granted' }], { max: 1 });
    return Portal.chipList(list.map(offeringLabel), { max: 1, mono: true, title: 'Allowed offerings' });
  }

  /**
   * Allowed offerings picker (v2). Two choices first: Unlimited, or only the offerings I pick.
   * Then a search box and one section per provider: an "All <provider> offerings" switch
   * (stored as the bare gateway key, includes offerings added later) and its offerings, with a live count.
   * Returns { node, read, validate }; read() is [] for Unlimited.
   */
  function offeringPicker(selected, prefix) {
    const intent = el('p', { className: 'note' }, [iconEl('info'), el('span', { text: NOT_ENFORCED })]);
    if (!OFFERINGS.length) {
      const empty = el('p', { className: 'note' }, [iconEl('info'), el('span', { text: 'No offerings granted to your account yet. A key you mint now reaches everything the platform grants you later.' })]);
      return { node: empty, read: () => [], validate: () => true };
    }
    const mode = (value, title, desc, checked) => radioCard(`${prefix}-mode`, value, title, desc, checked);
    const modes = el('div', { className: 'radio-cards radio-cards--2', attrs: { role: 'radiogroup', 'aria-label': 'Allowed offerings' } }, [
      mode('all', 'Unlimited', 'Reaches everything my account is granted, also offerings added later.', !selected.length),
      mode('pick', 'Limit this key to specific offerings', 'Records which offerings this key is meant for.', selected.length > 0),
    ]);
    const search = el('input', { className: 'input', attrs: { type: 'search', id: `${prefix}-search`, placeholder: 'Search offerings', 'aria-label': 'Search offerings', autocomplete: 'off' } });
    const summary = el('p', { className: 'og-summary', attrs: { 'aria-live': 'polite' } });
    const sections = PROVIDERS.map((provider) => {
      const ids = OFFERINGS.filter((o) => o.startsWith(`${provider}.`));
      const allBox = el('input', { attrs: { type: 'checkbox', role: 'switch', name: `${prefix}-provider`, value: provider, checked: selected.includes(provider) } });
      const count = el('span', { className: 'og__count' });
      const items = ids.map((o) => el('label', { className: 'check og__item', attrs: { 'data-offering': o.toLowerCase() } }, [
        el('input', { attrs: { type: 'checkbox', name: `${prefix}-offering`, value: o, checked: selected.includes(o) } }),
        el('span', { className: 'og__name' }, [el('span', { className: 'og__prefix', text: `${provider}.` }), el('span', { text: o.slice(provider.length + 1) })]),
      ]));
      const section = el('section', { className: 'og', attrs: { 'data-provider': provider } }, [
        el('header', { className: 'og__head' }, [
          el('span', { className: 'og__title' }, [el('b', { text: provider }), count]),
          el('label', { className: 'og__all' }, [allBox, el('span', { text: 'All offerings, incl. new ones' })]),
        ]),
        el('div', { className: 'og__items' }, items),
      ]);
      return { provider, ids, allBox, count, items, section };
    });
    const list = el('div', { className: 'og-list' }, sections.map((x) => x.section));
    const picker = el('div', { className: 'og-picker' }, [search, list, summary]);
    const isAll = () => modes.querySelector('input:checked').value === 'all';
    const read = () => (isAll() ? [] : sections.flatMap((x) => (x.allBox.checked ? [x.allBox.value] : x.items.map((i) => i.querySelector('input')).filter((i) => i.checked).map((i) => i.value))));
    const sync = () => {
      picker.hidden = isAll();
      sections.forEach((x) => {
        const boxes = x.items.map((i) => i.querySelector('input'));
        boxes.forEach((b) => { b.disabled = x.allBox.checked; });
        const n = x.allBox.checked ? x.ids.length : boxes.filter((b) => b.checked).length;
        x.count.textContent = x.allBox.checked ? 'All' : `${n} of ${x.ids.length}`;
        x.section.classList.toggle('is-on', n > 0);
        x.section.classList.toggle('is-all', x.allBox.checked);
      });
      const r = read();
      summary.textContent = isAll() ? '' : r.length ? `Allowed: ${r.map(offeringLabel).join(', ')}` : 'Nothing chosen yet.';
    };
    search.addEventListener('input', () => {
      const q = search.value.trim().toLowerCase();
      sections.forEach((x) => {
        let any = x.provider.toLowerCase().includes(q);
        x.items.forEach((i) => { const hit = !q || any || i.dataset.offering.includes(q); i.hidden = !hit; any = any || hit; });
        x.section.hidden = !any;
      });
    });
    // Turning a provider's "All" on shows its offerings ticked; turning it off restores what was ticked before
    sections.forEach((x) => x.allBox.addEventListener('change', () => {
      x.items.map((i) => i.querySelector('input')).forEach((b) => {
        if (x.allBox.checked) { b.dataset.was = String(b.checked); b.checked = true; } else { b.checked = b.dataset.was === 'true'; }
      });
    }));
    sections.filter((x) => x.allBox.checked).forEach((x) => x.items.forEach((i) => { const b = i.querySelector('input'); b.dataset.was = 'false'; b.checked = true; }));
    modes.addEventListener('change', sync);
    list.addEventListener('change', sync);
    sync();
    const node = el('div', { className: 'stack--tight' }, [modes, intent, picker]);
    const validate = () => {
      const n = read().length;
      return Portal.fieldError(search, isAll() ? '' : !n ? 'Choose at least one offering, or pick Unlimited.' : n > MAX_OFFERINGS ? `Choose at most ${MAX_OFFERINGS} entries. A whole gateway counts as one.` : '');
    };
    return { node, read, validate };
  }

  /** Edit allowed offerings (v2): a side panel on the right, like Create key. */
  function editOfferings(k) {
    const picker = offeringPicker(k.offerings, 'eo');
    const drawer = Portal.drawer.open({ title: 'Edit allowed offerings', subtitle: k.label ? `${k.label} · ${k.id}` : k.id });
    const save = btn('Save changes', { variant: 'primary', onClick: async () => {
      if (!picker.validate()) return;
      save.setAttribute('aria-busy', 'true');
      await Portal.request(null, { delay: 400 });
      k.offerings = picker.read();
      drawer.close();
      apply();
      Portal.toast(k.offerings.length ? `${keyName(k)}: limited to ${k.offerings.length} ${k.offerings.length === 1 ? 'entry' : 'entries'}` : `${keyName(k)}: unlimited`);
    } });
    drawer.setBody([picker.node]);
    drawer.setFooter([btn('Cancel', { onClick: () => drawer.close() }), save]);
  }

  /* Create key drawer --------------------------------------------------------------------- */
  const field = (label, control, help, forId) => el('div', { className: 'field' }, [
    el('label', { className: 'field__label', text: label, attrs: { for: forId || control.id } }),
    control,
    help ? el('p', { className: 'field__help', text: help }) : null,
  ]);

  function radioCard(name, value, title, desc, checked) {
    return el('label', { className: 'radio-card' }, [
      el('input', { attrs: { type: 'radio', name, value, checked } }),
      el('span', { className: 'radio-card__body' }, [el('span', { className: 'radio-card__title', text: title }), el('span', { className: 'radio-card__desc', text: desc })]),
      el('span', { className: 'radio-card__dot', attrs: { 'aria-hidden': 'true' } }),
    ]);
  }

  function checkOption(name, value, title, desc, checked) {
    return el('label', { className: 'check' }, [
      el('input', { attrs: { type: 'checkbox', name, value, checked } }),
      el('span', { className: 'check__text' }, [el('span', { className: title.includes('.') ? 'u-mono' : '', text: title }), desc ? el('span', { className: 'check__desc', text: desc }) : null]),
    ]);
  }

  function group(labelText, id, children) {
    return el('div', { className: 'field', attrs: { role: 'group', 'aria-labelledby': id } }, [el('p', { className: 'field__label', text: labelText, attrs: { id } }), ...children]);
  }

  /** Returns the lines of the allowlist that are not IPv4 addresses or CIDR ranges. */
  const invalidIps = (lines) => lines.filter((line) => !IP_PATTERN.test(line));

  function openCreate({ preselect = [] } = {}) {
    const name = el('input', { className: 'input', attrs: { id: 'ck-name', maxlength: String(NAME_MAX), autocomplete: 'off', placeholder: 'Production checkout' } });
    const envCards = el('div', { className: 'radio-cards radio-cards--2', attrs: { role: 'radiogroup', 'aria-label': 'Environment' } }, [
      radioCard('ck-env', 'test', 'Test (recommended)', 'Test data only. No real money moves.', true),
      radioCard('ck-env', 'live', 'Live', 'Real payments and cards.', false),
    ]);
    const scopeList = el('div', { className: 'stack stack--tight' }, SCOPES.map((s) => checkOption('ck-scope', s.id, s.label, s.desc, s.id === 'payments' || preselect.includes(s.id))));
    const picker = offeringPicker([], 'ck');
    const counter = el('span', { className: 't-meta', text: `0/${NAME_MAX}`, attrs: { 'aria-live': 'polite' } });
    name.addEventListener('input', () => { counter.textContent = `${name.value.length}/${NAME_MAX}`; });
    const ips = el('textarea', { className: 'input textarea input--mono', attrs: { id: 'ck-ips', rows: '3', maxlength: '1000', autocomplete: 'off', spellcheck: 'false', placeholder: '34.120.18.0/24\n52.14.201.7' } });

    const drawer = Portal.drawer.open({
      title: 'Create API key',
      subtitle: 'The secret is shown once after you create the key.',
    });
    drawer.setBody([
      preselect.includes('cards') ? el('p', { className: 'note' }, [iconEl('cards'), el('span', { text: 'Needed for the card program. Cards is preselected so this key can reach cardholders, cards and card orders.' })]) : null,
      el('div', { className: 'form-grid' }, [
        el('div', { className: 'field' }, [
          el('div', { className: 'field__row' }, [el('label', { className: 'field__label', text: 'Key label (optional)', attrs: { for: 'ck-name' } }), counter]),
          name,
          el('p', { className: 'field__help', text: 'Only your team sees this. Up to 100 characters; the API refuses longer labels. Without one, the key shows as "Unlabeled key".' }),
        ]),
        group('Environment', 'ck-env-label', [envCards]),
        group('Scopes', 'ck-scope-label', [scopeList]),
        group('Allowed offerings', 'ck-off-label', [picker.node]),
        field('IP allowlist (optional)', ips, 'One IPv4 address or CIDR range per line. Leave empty to allow any IP.'),
      ]),
    ]);
    drawer.setFooter([
      btn('Cancel', { attrs: { 'data-dialog-close': '' } }),
      btn('Create key', { variant: 'primary', onClick: () => submitCreate(drawer, { name, ips, picker }) }),
    ]);
    window.setTimeout(() => name.focus(), 50);
  }

  function submitCreate(drawer, { name, ips, picker }) {
    const form = drawer.body;
    const scopes = [...form.querySelectorAll('[name="ck-scope"]:checked')].map((i) => i.value);
    const offerings = picker.read();
    const ipLines = ips.value.split('\n').map((l) => l.trim()).filter(Boolean);
    const badIps = invalidIps(ipLines);
    const label = name.value.trim();

    const checks = [
      Portal.fieldError(name, label.length > NAME_MAX ? `Use at most ${NAME_MAX} characters.` : ''),
      Portal.fieldError(form.querySelector('[name="ck-scope"]'), scopes.length ? '' : 'Choose at least one scope.'),
      picker.validate(),
      Portal.fieldError(ips, badIps.length ? `Not an IPv4 address or CIDR range: ${badIps[0].slice(0, 40)}` : ''),
    ];
    if (checks.includes(false)) { form.querySelector('[aria-invalid="true"]')?.focus(); return; }

    const env = form.querySelector('[name="ck-env"]:checked').value;
    const key = { id: newKeyId(env), label, env, scopes, offerings, ips: ipLines, created: new Date(NOW).toISOString(), lastUsed: null, status: 'active' };
    keys.unshift(key);
    drawer.close();
    filters.env = env;
    $('[data-filter="env"]').portalSelect?.(env);
    apply();
    revealSecret({ title: `Key created: ${keyName(key)}`, intro: `Use this as the X-Api-Key header for ${env === 'test' ? 'Test' : 'Live'} requests.`, secret: `${key.id}.${randomString(SECRET_LENGTH)}` });
  }

  /* Row actions ---------------------------------------------------------------------------- */
  function renameKey(k) {
    const input = el('input', { className: 'input', attrs: { id: 'rn-name', value: k.label, maxlength: String(NAME_MAX), autocomplete: 'off', placeholder: 'Production checkout' } });
    const save = () => {
      k.label = input.value.trim();
      Portal.dialog.close(dialog);
      apply();
      Portal.toast('Key renamed');
    };
    input.addEventListener('keydown', (event) => { if (event.key === 'Enter') save(); });
    const dialog = openDialog({
      title: 'Rename key',
      body: [el('div', { className: 'field' }, [el('label', { className: 'field__label', text: 'Label', attrs: { for: 'rn-name' } }), input, el('p', { className: 'field__help', text: `Key ID ${maskId(k.id)} does not change. Leave empty to show the key ID instead.` })])],
      footer: [btn('Cancel', { attrs: { 'data-dialog-close': '' } }), btn('Save', { variant: 'primary', onClick: save })],
    });
    input.select();
  }

  const lastUsedText = (k) => (k.lastUsed ? `${fmt.relative(k.lastUsed)} (${fmt.dateTime(k.lastUsed)} UTC)` : 'Never');

  async function rotateKey(k) {
    const ok = await Portal.confirm({
      title: `Rotate the secret for ${keyName(k)}?`,
      confirmLabel: 'Rotate secret',
      message: 'A new secret is created now. The old secret keeps working for 24 hours so you can deploy the new one, then it stops working.',
      details: [['Key ID', maskId(k.id)], ['Last used', lastUsedText(k)]],
    });
    if (!ok) return;
    revealSecret({ title: `New secret for ${keyName(k)}`, intro: 'The old secret stops working in 24 hours. The key ID stays the same.', secret: `${k.id}.${randomString(SECRET_LENGTH)}` });
  }

  async function revokeKey(k) {
    const ok = await Portal.confirm({
      title: `Revoke ${keyName(k)}?`,
      tone: 'danger',
      confirmLabel: 'Revoke key',
      cancelLabel: 'Keep key',
      message: 'Requests using this key will fail immediately. This cannot be undone.',
      details: [['Key ID', maskId(k.id)], ['Environment', k.env === 'live' ? 'Live' : 'Test'], ['Last used', lastUsedText(k)]],
    });
    if (!ok) return;
    k.status = 'revoked';
    apply();
    Portal.toast(`${keyName(k)} revoked`);
  }

  /* Header, palette entries and deep link ------------------------------------------------- */
  $('[data-create-key]').addEventListener('click', () => openCreate());
  Portal.searchIndex = [
    { label: 'Create API key', hint: 'API keys', run: () => openCreate() },
    { label: 'Create a key with the Cards scope', hint: 'Card program access', run: () => openCreate({ preselect: ['cards'] }) },
    ...keys.map((k) => ({ label: keyName(k), hint: maskId(k.id), run: () => { filters.env = k.env; $('[data-filter="env"]').portalSelect?.(k.env); apply(); } })),
  ];
  if (params.get('scope') === 'cards') window.setTimeout(() => openCreate({ preselect: ['cards'] }), 400);
})();
