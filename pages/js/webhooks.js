/*
 * Webhooks: up to 10 endpoints per account, 24 h delivery KPIs, and an endpoint table with one overflow menu per
 * row (edit, send test event, disable/enable, delete). Endpoint status is ENABLED or DISABLED; "Failing" is a
 * separate health chip computed from recent deliveries. The add/edit drawer validates a public https URL and
 * subscribes to named events (grouped by the text before the first dot); a new endpoint starts ENABLED and shows
 * its signing secret once. The detail drawer has Overview (masked secret, rotate = new secret shown once, events,
 * retry policy) and Deliveries (request with the X-Webhook-* headers, retry dead letters, send a test event).
 * Send test event, Retry and the response body / duration are proposals the backend does not have yet.
 */
(function () {
  'use strict';

  const Portal = window.Portal;
  const { el, btn, iconEl, fmt } = Portal;
  const endpoints = Portal.data.webhookEndpoints;
  const deliveries = Portal.data.webhookDeliveries;
  const RETRY_MINUTES = Portal.data.webhookRetryMinutes;
  const nextAttempt = Portal.data.nextWebhookAttempt;
  const EVENT_GROUPS = Portal.data.webhookEvents;
  const NOW = Date.UTC(2026, 10, 27, 12);
  const DAY = 86400000;
  const MAX_ENDPOINTS = 10;
  const MAX_ATTEMPTS = RETRY_MINUTES.length + 1;
  const MASKED_SECRET = '•'.repeat(16);
  const HEX = '0123456789abcdef';
  const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  const PRIVATE_V4 = [/^10\./, /^127\./, /^0\./, /^169\.254\./, /^192\.168\./, /^172\.(1[6-9]|2\d|3[01])\./, /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./];
  const $ = (s, scope = document) => scope.querySelector(s);
  const at = (offsetMs = 0) => new Date(NOW + offsetMs).toISOString();

  /* Helpers ------------------------------------------------------------------------------ */
  function randomString(length, alphabet = ALPHABET) {
    const limit = 256 - (256 % alphabet.length);
    let out = '';
    while (out.length < length) {
      crypto.getRandomValues(new Uint8Array(length)).forEach((b) => { if (b < limit && out.length < length) out += alphabet[b % alphabet.length]; });
    }
    return out;
  }
  const newSecret = () => randomString(64, HEX);
  const uuid = () => { const h = randomString(32, HEX); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20)}`; };
  const kv = (pairs) => el('dl', { className: 'kv' }, pairs.flatMap(([k, v]) => [el('dt', { text: k }), el('dd', {}, [v])]));
  /** Copy button for a secret: shared copy animation, and a toast that never echoes the value. */
  const secretCopyButton = (secret) => el('button', {
    className: 'copy__btn', attrs: { type: 'button', 'data-copy': secret, 'data-copy-toast': 'Signing secret copied to the clipboard', 'aria-label': 'Copy signing secret' },
  }, [iconEl('copy', 'icon-copy'), iconEl('check', 'icon-check')]);
  function urlCopy(url) {
    const node = Portal.copyable(url, { label: 'Copy endpoint URL' });
    node.firstChild.classList.add('endpoint-url');
    node.firstChild.title = url;
    return node;
  }
  const STATUS_LABEL = { ENABLED: 'Enabled', DISABLED: 'Disabled' };
  const statusBadge = (status) => Portal.badge(status === 'ENABLED' ? 'active' : 'disabled', STATUS_LABEL[status]);
  const DELIVERY = { PENDING: ['retrying', 'Pending / retrying'], DELIVERED: ['delivered', 'Delivered'], DEAD_LETTER: ['dead', 'Dead letter'] };
  const deliveryBadge = (status) => Portal.badge(...DELIVERY[status]);
  const endpointDeliveries = (e) => deliveries.filter((d) => d.endpointPublicId === e.publicId);
  const findEndpoint = (id) => endpoints.find((e) => e.publicId === id) || null;
  const lastResponse = (d) => d.lastError || (d.lastResponseStatus ? `HTTP ${d.lastResponseStatus}` : 'No attempt yet');
  const attemptsText = (d) => (d.attemptCount ? `${d.attemptCount} failed ${d.attemptCount === 1 ? 'attempt' : 'attempts'}` : 'No failed attempts');
  /** Health, computed from recent deliveries (not a status): failing when the latest delivery to an enabled endpoint did not get through. */
  function isFailing(e) {
    if (e.status !== 'ENABLED') return false;
    const latest = endpointDeliveries(e).reduce((max, d) => (!max || d.createdAt > max.createdAt ? d : max), null);
    return Boolean(latest && latest.status !== 'DELIVERED');
  }
  const statusCell = (e) => el('span', { className: 'wh-status-cell' }, [
    statusBadge(e.status),
    isFailing(e) ? el('span', { className: 'badge badge--danger badge--plain', text: 'Failing', attrs: { title: 'Health from recent deliveries: the latest delivery to this endpoint failed.' } }) : null,
  ]);
  /** Disabling or deleting an endpoint dead-letters its deliveries still waiting to be sent. Returns how many. */
  function deadLetterPending(e) {
    const pending = endpointDeliveries(e).filter((d) => d.status === 'PENDING');
    pending.forEach((d) => { d.status = 'DEAD_LETTER'; });
    return pending.length;
  }
  const droppedText = (n) => (n ? ` ${n} waiting ${n === 1 ? 'delivery was' : 'deliveries were'} dead-lettered.` : '');

  /** Rejects non-https URLs, credentials, localhost and private or link-local addresses. */
  function urlProblem(value) {
    let url;
    try { url = new URL(value); } catch { return 'Enter a full URL, for example https://api.example.com/webhooks.'; }
    if (url.protocol !== 'https:') return 'The URL must start with https://.';
    if (url.username || url.password) return 'Remove the user name and password from the URL.';
    const host = url.hostname.toLowerCase();
    if (host === 'localhost' || /\.(localhost|local|internal)$/.test(host)) return 'Use a public address. Localhost and internal hosts cannot receive webhooks.';
    if (host.startsWith('[') || PRIVATE_V4.some((re) => re.test(host))) return 'Use a public address. Private and loopback IPs cannot receive webhooks.';
    if (!host.includes('.')) return 'Use a fully qualified domain name.';
    return '';
  }

  function stats(endpoint) {
    const list = endpointDeliveries(endpoint);
    const week = list.filter((d) => NOW - new Date(d.createdAt).getTime() <= 7 * DAY);
    const last = list.reduce((max, d) => (d.createdAt > max ? d.createdAt : max), '');
    return { rate: week.length ? (week.filter((d) => d.status === 'DELIVERED').length / week.length) * 100 : null, last };
  }

  /* Header count + KPIs ---------------------------------------------------------------- */
  function renderCount() {
    const full = endpoints.length >= MAX_ENDPOINTS;
    $('[data-endpoint-count]').textContent = `${endpoints.length} / ${MAX_ENDPOINTS} endpoints`;
    $('[data-add-endpoint]').disabled = full;
    $('[data-limit-note]').hidden = !full;
  }

  function renderKpis() {
    const day = deliveries.filter((d) => NOW - new Date(d.createdAt).getTime() <= DAY);
    const delivered = day.filter((d) => d.status === 'DELIVERED').length;
    const pending = deliveries.filter((d) => d.status === 'PENDING');
    const soonest = pending.map(nextAttempt).sort()[0];
    const set = (key, value, meta) => { $(`[data-kpi="${key}"]`).textContent = value; $(`[data-kpi-meta="${key}"]`).textContent = meta; };
    set('total', fmt.count(day.length), `across ${endpoints.filter((e) => e.status === 'ENABLED').length} enabled endpoints`);
    set('rate', day.length ? `${((delivered / day.length) * 100).toFixed(1)}%` : '–', `${fmt.count(delivered)} of ${fmt.count(day.length)} delivered`);
    set('retrying', fmt.count(pending.length), soonest ? `Next attempt at ${fmt.time(soonest)}` : `Retried after ${RETRY_MINUTES.join(', ')} min`);
    set('dead', fmt.count(deliveries.filter((d) => d.status === 'DEAD_LETTER').length), `Failed ${MAX_ATTEMPTS} attempts, or the endpoint was disabled or deleted.`);
  }

  Portal.lazy.register('webhook-kpis', { fetch: () => Portal.request(endpoints), render: renderKpis });

  /* Endpoints table ---------------------------------------------------------------------- */
  function eventChips(events) {
    if (events.includes('*')) return Portal.chipList([{ text: 'All events  *', title: 'Everything, including event types added later' }], { max: 1 });
    return Portal.chipList(events, { max: 1, mono: true, title: 'Also subscribed' });
  }

  const table = Portal.dataTable($('[data-table]'), {
    pageSize: MAX_ENDPOINTS,
    onRowClick: (e) => openDetail(e),
    rowLabel: (e) => `endpoint ${e.url}`,
    empty: { icon: 'webhook', title: 'No endpoints yet', text: 'Add an https endpoint to get payment and card events pushed to your server.', action: btn('Add endpoint', { variant: 'primary', iconName: 'plus', onClick: () => openForm() }) },
    columns: [
      { label: 'Endpoint', filter: { type: 'text', value: (e) => `${e.url} ${e.description || ''}`, placeholder: 'URL or description' }, render: (e) => el('span', { className: 'endpoint-cell' }, [urlCopy(e.url), e.description ? el('span', { className: 'cell-sub', text: e.description }) : null]) },
      { label: 'Events', render: (e) => eventChips(e.enabledEvents) },
      { label: 'Status', filter: { type: 'options', value: (e) => e.status, label: (v) => STATUS_LABEL[v] }, render: statusCell },
      { label: '7-day success', num: true, filter: { type: 'number', value: (e) => stats(e).rate }, render: (e) => { const r = stats(e).rate; return el('span', { className: r === null ? 'u-muted' : '', text: r === null ? 'No deliveries' : `${r.toFixed(1)}%` }); } },
      { label: 'Last delivery', filter: { type: 'date', value: (e) => stats(e).last }, render: (e) => { const last = stats(e).last; return el('span', { className: 'u-muted', text: last ? fmt.relative(last) : 'Never' }); } },
      { label: 'Actions', className: 'cell-actions', render: rowMenu },
    ],
  });

  function rowMenu(e) {
    const enabled = e.status === 'ENABLED';
    return Portal.menu.button(() => [
      { label: 'Edit', icon: 'edit', description: 'URL, description, status and events', onSelect: () => openForm(e) },
      { label: enabled ? 'Disable' : 'Enable', icon: 'power', description: enabled ? 'Pause it; waiting deliveries are dropped' : 'Resume it for new events', onSelect: () => toggleEndpoint(e) },
      { label: 'Rotate', icon: 'rotate', description: 'New signing secret, shown once', onSelect: () => rotateSecret({ endpoint: e }) },
      'separator',
      { label: 'Delete', icon: 'trash', tone: 'danger', description: 'Final; waiting deliveries are dead-lettered', onSelect: () => deleteEndpoint(e) },
    ], `Actions for ${e.url}`);
  }

  function refresh() {
    renderCount();
    renderKpis();
    table.setRows([...endpoints]);
    renderQueue();
  }

  Portal.lazy.register('endpoints', { fetch: () => Portal.request(endpoints), render: refresh });

  async function toggleEndpoint(e) {
    if (e.status === 'ENABLED') {
      const ok = await Portal.confirm({
        title: 'Disable this endpoint?', confirmLabel: 'Disable endpoint',
        message: 'Deliveries still waiting to be sent to it will be dropped (marked failed). Enabling it again resumes it for new events only.',
        details: [['URL', e.url]],
      });
      if (!ok) return;
    }
    e.status = e.status === 'DISABLED' ? 'ENABLED' : 'DISABLED';
    e.updatedAt = at();
    const dropped = e.status === 'DISABLED' ? deadLetterPending(e) : 0;
    refresh();
    Portal.toast(e.status === 'DISABLED' ? `Endpoint disabled. Events are no longer sent to it.${droppedText(dropped)}` : 'Endpoint enabled for new events');
  }

  async function deleteEndpoint(e) {
    const ok = await Portal.confirm({
      title: 'Delete this endpoint?', tone: 'danger', confirmLabel: 'Delete endpoint', cancelLabel: 'Keep endpoint',
      message: 'Delete is final. Deliveries still waiting for it are dropped (marked failed); past deliveries stay in the delivery queue.',
      details: [['URL', e.url], ['Events', `${e.enabledEvents.length} subscribed`]],
    });
    if (!ok) return;
    const dropped = deadLetterPending(e);
    endpoints.splice(endpoints.indexOf(e), 1);
    refresh();
    Portal.toast(`Endpoint deleted.${droppedText(dropped)}`);
  }

  /* Add / edit drawer ------------------------------------------------------------------------ */
  const MAX_DESC = 100;
  const MAX_URL = 500;
  const PRESETS = [
    { id: 'all', label: 'All events', apply: () => ['*'] },
    { id: 'payments', label: 'Payments only', apply: () => Object.keys(EVENT_GROUPS).filter((g) => EVENT_GROUPS[g].area === 'payments').map((g) => `${g}.*`) },
    { id: 'cards', label: 'Cards only', apply: () => Object.keys(EVENT_GROUPS).filter((g) => EVENT_GROUPS[g].area === 'cards').map((g) => `${g}.*`) },
    { id: 'clear', label: 'Clear', apply: () => [] },
  ];

  /** One object group: a "group.*" checkbox (every type of the object, including later ones) and its types. */
  function eventGroup(name) {
    const group = EVENT_GROUPS[name];
    const wildcard = el('input', { attrs: { type: 'checkbox', name: 'wh-group', value: `${name}.*` } });
    const boxes = group.types.map((type) => el('input', { attrs: { type: 'checkbox', name: 'wh-event', value: type } }));
    return el('div', { className: 'event-group', attrs: { role: 'group', 'aria-label': `${name} events`, 'data-group': name } }, [
      el('label', { className: 'check event-group__head' }, [wildcard, el('span', {}, [el('span', { className: 't-label', text: name.toUpperCase() }), ' ', el('span', { className: 'u-mono u-muted', text: `${name}.*` })])]),
      el('div', { className: 'event-group__types' }, boxes.map((b) => el('label', { className: 'check' }, [b, el('span', { className: 'u-mono', text: b.value }), (group.sensitive || []).includes(b.value) ? el('span', { className: 'badge badge--warning badge--plain', text: 'OTP', attrs: { title: 'Carries a one-time passcode. Only subscribe a server that needs it.' } }) : null]))),
    ]);
  }

  /** Ticks the boxes for a subscription list and greys out what a wildcard already covers. */
  function setEvents(box, list) {
    const everything = box.querySelector('[name="wh-all"]');
    everything.checked = list.includes('*');
    box.querySelectorAll('[name="wh-group"]').forEach((g) => { g.checked = list.includes(g.value); });
    box.querySelectorAll('[name="wh-event"]').forEach((t) => { t.checked = list.includes(t.value); });
    syncEvents(box);
  }
  function syncEvents(box) {
    const everything = box.querySelector('[name="wh-all"]').checked;
    box.querySelectorAll('[data-group]').forEach((groupNode) => {
      const wildcard = groupNode.querySelector('[name="wh-group"]');
      wildcard.disabled = everything;
      groupNode.classList.toggle('is-covered', everything);
      groupNode.querySelectorAll('[name="wh-event"]').forEach((t) => { t.disabled = everything || wildcard.checked; });
    });
  }
  /** Reads the form back into a subscription list: ["*"], "group.*" entries and single types. */
  function readEvents(box) {
    if (box.querySelector('[name="wh-all"]').checked) return ['*'];
    const out = [];
    box.querySelectorAll('[data-group]').forEach((groupNode) => {
      const wildcard = groupNode.querySelector('[name="wh-group"]');
      if (wildcard.checked) out.push(wildcard.value);
      else groupNode.querySelectorAll('[name="wh-event"]:checked').forEach((t) => out.push(t.value));
    });
    return out;
  }

  function openForm(endpoint) {
    const editing = Boolean(endpoint);
    const url = el('input', { className: 'input input--mono', attrs: { id: 'wh-url', type: 'url', inputmode: 'url', maxlength: String(MAX_URL), autocomplete: 'off', spellcheck: 'false', placeholder: 'https://api.yourcompany.com/webhooks/portal', value: endpoint?.url, required: true } });
    const description = el('input', { className: 'input', attrs: { id: 'wh-desc', maxlength: String(MAX_DESC), autocomplete: 'off', placeholder: 'Production order service', value: endpoint?.description } });
    // A new endpoint always starts ENABLED; status is only editable afterwards.
    const enabled = !endpoint || endpoint.status === 'ENABLED';
    const status = editing ? el('div', { className: 'wh-status', attrs: { role: 'radiogroup', 'aria-labelledby': 'wh-status-label' } }, [
      el('label', { className: 'check' }, [el('input', { attrs: { type: 'radio', name: 'wh-status', value: 'ENABLED', checked: enabled } }), el('span', { text: 'Enabled' })]),
      el('label', { className: 'check' }, [el('input', { attrs: { type: 'radio', name: 'wh-status', value: 'DISABLED', checked: !enabled } }), el('span', { text: 'Disabled' })]),
    ]) : null;
    const everything = el('label', { className: 'check event-everything' }, [el('input', { attrs: { type: 'checkbox', name: 'wh-all', value: '*' } }), el('span', {}, [el('b', { text: 'Everything (including event types added later)' }), ' ', el('span', { className: 'u-mono u-muted', text: '*' })])]);
    const box = el('div', { className: 'event-groups' }, [everything, ...Object.keys(EVENT_GROUPS).map(eventGroup)]);
    box.addEventListener('change', () => syncEvents(box));
    const presets = el('div', { className: 'wh-presets', attrs: { role: 'group', 'aria-label': 'Presets' } }, PRESETS.map((pr) => btn(pr.label, { size: 'sm', onClick: () => { setEvents(box, pr.apply()); Portal.fieldError(box.querySelector('[name="wh-all"]'), ''); } })));
    setEvents(box, endpoint?.enabledEvents || ['payment.status_updated']);

    const drawer = Portal.drawer.open({ title: editing ? 'Edit webhook endpoint' : 'Add webhook endpoint', subtitle: editing ? endpoint.url : `Up to ${MAX_ENDPOINTS} endpoints per account. Each has its own signing secret. New endpoints start enabled.` });
    drawer.setBody(el('div', { className: 'form-grid' }, [
      el('div', { className: 'field' }, [el('label', { className: 'field__label', text: 'Endpoint URL', attrs: { for: 'wh-url' } }), url, el('p', { className: 'field__help', text: `Must be HTTPS, publicly resolvable, and at most ${MAX_URL} characters. Private, loopback and reserved hosts are refused.` })]),
      el('div', { className: 'field' }, [el('label', { className: 'field__label', text: 'Description (optional)', attrs: { for: 'wh-desc' } }), description, el('p', { className: 'field__help', text: `Up to ${MAX_DESC} characters. Blank clears it.` })]),
      editing ? el('div', { className: 'field' }, [el('p', { className: 'field__label', text: 'Status', attrs: { id: 'wh-status-label' } }), status, el('p', { className: 'field__help', text: 'Disabling dead-letters deliveries still waiting to be sent. Enabling resumes it for new events only.' })]) : null,
      el('div', { className: 'field', attrs: { role: 'group', 'aria-labelledby': 'wh-events-label' } }, [
        el('p', { className: 'field__label', text: 'Event subscriptions', attrs: { id: 'wh-events-label' } }),
        el('p', { className: 'field__help', text: 'Presets' }),
        presets,
        box,
      ]),
    ]));
    drawer.setFooter([
      btn('Cancel', { attrs: { 'data-dialog-close': '' } }),
      btn(editing ? 'Save changes' : 'Add endpoint', { variant: 'primary', onClick: () => submitForm(drawer, endpoint, { url, description, box }) }),
    ]);
    window.setTimeout(() => url.focus(), 50);
  }

  function submitForm(drawer, endpoint, { url, description, box }) {
    const value = url.value.trim();
    const events = readEvents(box);
    const desc = description.value.trim() || null;
    // POST answers 409 "You already hold 10." when the account is at the limit.
    const full = !endpoint && endpoints.length >= MAX_ENDPOINTS;
    const checks = [
      Portal.fieldError(url, (full ? `You already hold ${MAX_ENDPOINTS} endpoints. Delete one to add another.` : '') || (value.length > MAX_URL ? `Use at most ${MAX_URL} characters.` : '') || urlProblem(value)),
      Portal.fieldError(box.querySelector('[name="wh-all"]'), events.length ? '' : 'Choose at least one event, or a preset.'),
    ];
    if (checks.includes(false)) { drawer.body.querySelector('[aria-invalid="true"]')?.focus(); return; }
    if (endpoint) {
      const status = drawer.body.querySelector('[name="wh-status"]:checked').value;
      const dropped = status === 'DISABLED' && endpoint.status === 'ENABLED' ? deadLetterPending(endpoint) : 0;
      Object.assign(endpoint, { url: value, description: desc, enabledEvents: [...events].sort(), status, updatedAt: at() });
      drawer.close();
      refresh();
      Portal.toast(status === 'DISABLED' && dropped ? `Endpoint disabled.${droppedText(dropped)}` : 'Endpoint updated');
      return;
    }
    const created = { publicId: uuid(), url: value, description: desc, enabledEvents: [...events].sort(), status: 'ENABLED', createdAt: at(), updatedAt: at() };
    endpoints.push(created);
    refresh();
    showNewSecret(drawer, created, newSecret());
  }

  /**
   * Shows a signing secret once inside the drawer (after create or rotate); Done unlocks after acknowledging.
   * The secret is never stored: once the drawer closes it cannot be shown again.
   */
  function showNewSecret(drawer, endpoint, secret, { rotated = false } = {}) {
    const field = el('input', { className: 'input input--mono', attrs: { readonly: true, value: secret, autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Signing secret' } });
    const copy = secretCopyButton(secret);
    const ack = el('input', { attrs: { type: 'checkbox' } });
    const done = btn('Done', { variant: 'primary', attrs: { disabled: true }, onClick: () => drawer.close() });
    const guard = (event) => {
      if (event.target !== drawer.el || ack.checked) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      Portal.toast('Confirm you have stored the secret first', { icon: 'alert' });
    };
    window.addEventListener('cancel', guard, true);
    drawer.el.addEventListener('click', guard);
    drawer.el.addEventListener('close', () => { window.removeEventListener('cancel', guard, true); field.value = ''; copy.removeAttribute('data-copy'); });
    drawer.el.querySelector('.drawer__head [data-dialog-close]').hidden = true;
    ack.addEventListener('change', () => { done.disabled = !ack.checked; });
    drawer.setTitle(rotated ? 'Signing secret rotated' : 'Endpoint added');
    drawer.setBody([
      rotated
        ? el('p', { className: 'note note--warning' }, [iconEl('alert'), el('span', { text: 'The old secret stopped working immediately, including for deliveries still waiting to be retried.' })])
        : el('p', { className: 'note note--success' }, [iconEl('check-circle'), el('span', { text: `Events will be sent to ${endpoint.url}.` })]),
      el('section', { className: 'drawer__section' }, [
        el('h3', { className: 'drawer__section-title', text: rotated ? 'New signing secret' : 'Signing secret' }),
        el('div', { className: 'input-group input-group--trailing' }, [field, el('span', { className: 'input-group__action' }, [copy])]),
        el('p', { className: 'field__help', text: 'Every delivery carries X-Webhook-Signature: the hex HMAC-SHA256 of <X-Webhook-Timestamp>.<raw body> under this secret.' }),
      ]),
      el('p', { className: 'banner' }, [iconEl('alert'), el('span', { text: 'This secret is shown once and can never be revealed again. Store it now. If you lose it, rotate it.' })]),
      el('label', { className: 'check' }, [ack, el('span', { text: "I've stored this secret safely" })]),
    ]);
    drawer.setFooter([done]);
  }

  /* Endpoint detail drawer ---------------------------------------------------------------------- */
  function tabButton(id, label, selected) {
    return el('button', { className: 'tabs__tab', attrs: { type: 'button', role: 'tab', id: `wh-tab-${id}`, 'aria-controls': `wh-panel-${id}`, 'aria-selected': String(selected) }, dataset: { value: id } }, [label]);
  }

  function openDetail(endpoint, { tab = 'overview' } = {}) {
    const drawer = Portal.drawer.open({ title: endpoint.description || 'Endpoint', subtitle: endpoint.url });
    const overview = el('div', { className: 'stack drawer-panel', attrs: { role: 'tabpanel', id: 'wh-panel-overview', 'aria-labelledby': 'wh-tab-overview' } });
    const panel = el('div', { className: 'stack drawer-panel', attrs: { role: 'tabpanel', id: 'wh-panel-deliveries', 'aria-labelledby': 'wh-tab-deliveries' } });
    const tabs = el('div', { className: 'tabs', attrs: { role: 'tablist', 'aria-label': 'Endpoint details', 'data-tabs': '' } }, [
      tabButton('overview', 'Overview', tab === 'overview'),
      tabButton('deliveries', 'Deliveries', tab === 'deliveries'),
    ]);
    const ctx = { endpoint, drawer, overview, deliveries: panel };
    // One block wrapper: as a direct grid child of .drawer__body the scrollable tab list collapses to 0 height.
    drawer.setBody(el('div', {}, [tabs, overview, panel]));
    Portal.initTabs(drawer.el);
    renderOverview(ctx);
    renderDeliveries(ctx);
    drawer.setFooter([btn('Close', { attrs: { 'data-dialog-close': '' } }), btn('Edit endpoint', { iconName: 'edit', onClick: () => { drawer.close(); openForm(endpoint); } })]);
    if (tab === 'deliveries') window.setTimeout(() => panel.querySelector('select')?.focus(), 80);
  }

  function renderOverview(ctx) {
    const { endpoint } = ctx;
    const rotate = btn('Rotate', { size: 'sm', variant: 'ghost', iconName: 'rotate', onClick: () => rotateSecret(ctx) });
    ctx.overview.replaceChildren(
      kv([
        ['URL', Portal.copyable(endpoint.url, { label: 'Copy endpoint URL' })],
        ['Endpoint ID', Portal.copyable(endpoint.publicId, { label: 'Copy endpoint ID' })],
        ['Status', statusCell(endpoint)],
        ['Created', fmt.date(endpoint.createdAt)],
        ['Updated', fmt.dateTime(endpoint.updatedAt)],
        ['Signing secret', el('span', { className: 'secret-row' }, [
          el('span', { className: 'secret-row__value u-mono', text: MASKED_SECRET, attrs: { 'aria-label': 'Hidden' } }),
          el('span', { className: 't-meta', text: 'Shown once, when the endpoint was added or the secret rotated. It cannot be revealed again.' }),
          el('span', { className: 'secret-row__actions' }, [rotate]),
        ])],
      ]),
      el('section', { className: 'drawer__section' }, [
        el('h3', { className: 'drawer__section-title', text: `Events (${Portal.data.expandWebhookEvents(endpoint.enabledEvents).length} types)` }),
        el('div', { className: 'chips' }, endpoint.enabledEvents.map((e) => el('span', { className: 'chip chip--mono', text: e }))),
      ]),
      el('p', { className: 'note' }, [iconEl('info'), el('span', { text: `Retry policy: a failed delivery is retried ${RETRY_MINUTES.join(', ')} minutes later (${MAX_ATTEMPTS} attempts in all), then dead-lettered.` })]),
    );
  }

  /** Rotates the secret and shows the new one once, with the same acknowledge step as a new endpoint. */
  async function rotateSecret(ctx) {
    const ok = await Portal.confirm({
      title: 'Rotate the signing secret?', confirmLabel: 'Rotate secret',
      message: 'The old secret stops working immediately, including for deliveries still waiting to be retried. Update your verification code at once.',
      details: [['Endpoint', ctx.endpoint.url]],
    });
    if (!ok) return;
    ctx.endpoint.updatedAt = at();
    // From the row menu there is no drawer yet: open one just to show the new secret once.
    const drawer = ctx.drawer || Portal.drawer.open({ title: 'Signing secret rotated', subtitle: ctx.endpoint.url });
    showNewSecret(drawer, ctx.endpoint, newSecret(), { rotated: true });
    refresh();
  }

  function renderDeliveries(ctx) {
    const { endpoint } = ctx;
    const enabled = endpoint.status === 'ENABLED';
    const select = el('select', { className: 'select select--sm', attrs: { id: 'wh-test-event', 'aria-label': 'Event type for the test', disabled: !enabled } }, Portal.data.expandWebhookEvents(endpoint.enabledEvents).map((e) => el('option', { text: e, attrs: { value: e } })));
    const send = btn('Send test event', { size: 'sm', iconName: 'send', attrs: { disabled: !enabled }, onClick: () => sendTest(ctx, select.value) });
    const list = endpointDeliveries(endpoint).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    ctx.deliveries.replaceChildren(
      el('div', { className: 'test-event' }, [select, send, enabled ? null : el('span', { className: 't-meta', text: 'Enable the endpoint to send test events.' })]),
      list.length
        ? el('ul', { className: 'rows' }, list.map((d) => deliveryRow(ctx, d)))
        : el('div', { className: 'empty' }, [el('span', { className: 'empty__icon' }, [iconEl('send')]), el('p', { className: 'empty__title', text: 'No deliveries yet' }), el('p', { className: 'empty__text', text: 'Send a test event to check your endpoint responds with a 2xx code.' })]),
    );
  }

  function deliveryRow(ctx, d) {
    const open = () => renderDelivery(ctx, d);
    return el('li', { className: `rows__item delivery-row${d.isNew ? ' is-new' : ''}`, attrs: { tabindex: '0', role: 'button', 'aria-label': `Delivery ${d.eventType}, ${DELIVERY[d.status][1]}` }, on: { click: open, keydown: (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(); } } } }, [
      el('span', { className: 'rows__main' }, [
        el('span', { className: 'u-mono', text: d.eventType }),
        el('span', { className: 'rows__sub', text: `${fmt.dateTime(d.createdAt)} · ${attemptsText(d)} · ${lastResponse(d)}` }),
      ]),
      el('span', { className: 'rows__meta' }, [deliveryBadge(d.status), iconEl('chevron-right')]),
    ]);
  }

  /** The request as sent: flat JSON body, X-Webhook-* headers. The signature shown is a placeholder, not a real HMAC. */
  function requestText(endpoint, d) {
    const url = new URL(endpoint.url);
    const signature = Array.from(d.publicId + endpoint.publicId, (c) => c.charCodeAt(0).toString(16)).join('').slice(0, 64);
    return [
      `POST ${url.pathname} HTTP/1.1`, `Host: ${url.host}`, 'Content-Type: application/json',
      `X-Webhook-Id: ${d.publicId}`, `X-Webhook-Timestamp: ${new Date(d.createdAt).getTime()}`, `X-Webhook-Signature: ${signature}`, `X-Webhook-Event: ${d.eventType}`,
      '', JSON.stringify(d.payload, null, 2),
    ].join('\n');
  }

  function responseText(d) {
    if (d.status === 'DELIVERED') return `HTTP/1.1 ${d.lastResponseStatus} OK\nContent-Type: application/json\n\n{\n  "received": true\n}`;
    if (!d.lastResponseStatus) return d.lastError || 'No attempt yet';
    const reason = { 404: 'Not Found', 500: 'Internal Server Error', 502: 'Bad Gateway', 503: 'Service Unavailable', 504: 'Gateway Timeout' }[d.lastResponseStatus] || 'Error';
    return `HTTP/1.1 ${d.lastResponseStatus} ${reason}\nContent-Type: text/plain\n\nupstream connect error or disconnect/reset before headers`;
  }

  function renderDelivery(ctx, d) {
    const back = btn('All deliveries', { size: 'sm', variant: 'ghost', iconName: 'chevron-left', onClick: () => renderDeliveries(ctx) });
    ctx.deliveries.replaceChildren(
      el('div', { className: 'field__row' }, [back, d.status === 'DEAD_LETTER' ? btn('Retry delivery', { size: 'sm', variant: 'primary', iconName: 'rotate', onClick: () => retryDelivery(ctx, d) }) : null]),
      kv([
        ['Event', el('span', { className: 'u-mono', text: d.eventType })],
        ['Status', deliveryBadge(d.status)],
        ['Attempts', attemptsText(d)],
        ['Last response', `${lastResponse(d)} · ${fmt.count(d.durationMs)} ms`],
        ['Created', `${fmt.dateTime(d.createdAt)} UTC`],
        d.status === 'DELIVERED' ? ['Delivered', `${fmt.dateTime(d.deliveredAt)} UTC`] : d.status === 'PENDING' ? ['Next attempt', `${fmt.dateTime(nextAttempt(d))} UTC`] : null,
        ['Delivery ID', Portal.copyable(d.publicId)],
      ].filter(Boolean)),
      Portal.codePanel(`Request · POST ${ctx.endpoint.url}`, requestText(ctx.endpoint, d)),
      Portal.codePanel(`Response · ${lastResponse(d)}`, responseText(d)),
    );
    ctx.deliveries.querySelector('button')?.focus();
  }

  /** Retry of a dead letter (proposal: the partner retry route is not published by the backend yet). */
  async function redeliver(d) {
    const endpoint = findEndpoint(d.endpointPublicId);
    if (!endpoint || endpoint.status !== 'ENABLED') { Portal.toast(endpoint ? 'Enable the endpoint first' : 'This endpoint no longer exists', { icon: 'alert' }); return false; }
    await Portal.request(null, { delay: 500 });
    Object.assign(d, { status: 'DELIVERED', lastResponseStatus: 200, lastError: null, deliveredAt: at(), durationMs: 142 });
    Portal.toast('Delivery retried: HTTP 200');
    return true;
  }

  async function retryDelivery(ctx, d) {
    if (!(await redeliver(d))) return;
    renderDelivery(ctx, d);
    refresh();
  }

  /** Send test event (proposal: no such route in the backend yet). */
  function sendTest(ctx, type) {
    const failing = isFailing(ctx.endpoint);
    const objectId = uuid();
    const d = {
      publicId: uuid(), endpointPublicId: ctx.endpoint.publicId, eventType: type,
      status: failing ? 'PENDING' : 'DELIVERED', attemptCount: failing ? 1 : 0, lastResponseStatus: failing ? 503 : 200, lastError: failing ? 'HTTP 503' : null,
      deliveredAt: failing ? null : at(), createdAt: at(), eventId: `evt_test_${randomString(8, HEX)}`, objectId, durationMs: failing ? 10000 : 118, isNew: true,
      payload: { eventType: type, test: true, objectPublicId: objectId, occurredAt: at() },
    };
    deliveries.unshift(d);
    renderDeliveries(ctx);
    d.isNew = false;
    table.refresh();
    renderKpis();
    renderQueue();
    Portal.toast(failing ? 'Test event sent: HTTP 503. It will be retried.' : 'Test event delivered: HTTP 200', failing ? { icon: 'alert' } : undefined);
  }

  /* Header, palette entries ----------------------------------------------------------------------- */
  $('[data-add-endpoint]').addEventListener('click', () => openForm());
  Portal.searchIndex = [
    { label: 'Add webhook endpoint', hint: 'Webhooks', run: () => { if (endpoints.length < MAX_ENDPOINTS) openForm(); } },
    ...endpoints.map((e) => ({ label: e.url, hint: e.description || '', run: () => openDetail(e) })),
  ];

  /* Delivery queue (round 12): every delivery across endpoints, newest first (GET /dashboard/webhooks). -------- */
  const queueFilter = { status: '', endpoint: '' };
  const shortId = (id) => `${id.slice(0, 8)}…`;
  function nextOrDelivered(d) {
    if (d.status === 'DELIVERED') return el('span', { className: 'u-muted', text: fmt.dateTime(d.deliveredAt) });
    if (d.status === 'DEAD_LETTER') return el('span', { className: 'u-muted', text: 'Stopped' });
    return el('span', { text: `Next try ${fmt.time(nextAttempt(d))}` });
  }
  function endpointCell(r) {
    if (!r.d.endpointPublicId) return el('span', { className: 'chip', text: 'Legacy', attrs: { title: 'Delivery predates the per-endpoint migration' } });
    return el('span', {}, [
      el('span', { className: 'u-mono u-muted', text: shortId(r.d.endpointPublicId), attrs: { title: r.endpoint ? `${r.d.endpointPublicId} · ${r.endpoint.url}` : r.d.endpointPublicId } }),
      r.endpoint ? null : el('span', { className: 'cell-sub', text: 'Deleted endpoint' }),
    ]);
  }
  const queueTable = Portal.dataTable($('[data-queue]'), {
    pageSize: 20,
    rowLabel: (r) => `delivery ${r.d.publicId}`,
    onRowClick: (r) => (r.endpoint ? openDetail(r.endpoint, { tab: 'deliveries' }) : Portal.toast(r.d.endpointPublicId ? 'This endpoint was deleted. Its deliveries stay in the queue.' : 'Legacy delivery: it predates per-endpoint webhooks.')),
    empty: { icon: 'webhook', title: 'No webhooks found in your queue', text: 'Try another status or clear the endpoint ID.' },
    columns: [
      { label: 'Delivery ID', filter: { type: 'text', value: (r) => r.d.publicId, placeholder: 'UUID' }, render: (r) => el('span', { className: 'u-mono', text: shortId(r.d.publicId), attrs: { title: r.d.publicId } }) },
      { label: 'Event type', filter: { type: 'options', value: (r) => r.d.eventType, label: String }, render: (r) => el('span', { className: 'u-mono', text: r.d.eventType }) },
      { label: 'Endpoint', render: endpointCell },
      { label: 'Status', render: (r) => deliveryBadge(r.d.status) },
      { label: 'Attempts', num: true, sort: (r) => r.d.attemptCount, render: (r) => el('span', { className: 'u-num', text: `${r.d.attemptCount} / ${MAX_ATTEMPTS}`, attrs: { title: 'Failed attempts so far. 0 = delivered on the first try.' } }) },
      { label: 'Next / delivered at', filter: { type: 'date', value: (r) => r.d.createdAt }, render: (r) => nextOrDelivered(r.d) },
      { label: 'Last response', render: (r) => el('span', { className: `u-mono ${r.d.lastError ? 'wh-code--bad' : 'wh-code--ok'}`, text: lastResponse(r.d) }) },
      { label: 'Action', className: 'cell-actions', render: (r) => (r.d.status === 'DEAD_LETTER' ? btn('Retry delivery', { size: 'sm', iconName: 'rotate', onClick: (ev) => { ev.stopPropagation(); retryFromQueue(r); } }) : null) },
    ],
  });

  /** Status filter and an exact match on endpointPublicId, like the API's query parameters. */
  function queueRows() {
    const id = queueFilter.endpoint.trim().toLowerCase();
    return deliveries.map((d) => ({ id: d.publicId, d, endpoint: findEndpoint(d.endpointPublicId) }))
      .filter((r) => (!queueFilter.status || r.d.status === queueFilter.status) && (!id || (r.d.endpointPublicId || '').toLowerCase() === id))
      .sort((a, b) => b.d.createdAt.localeCompare(a.d.createdAt));
  }
  function renderQueue() { queueTable.setRows(queueRows()); }

  async function retryFromQueue(r) {
    if (await redeliver(r.d)) refresh();
  }

  document.querySelector('[data-queue-filter="status"]').addEventListener('change', (e) => { queueFilter.status = e.target.value; renderQueue(); });
  // Status applies at once; the endpoint UUID applies on Apply or Enter (exact match).
  const endpointInput = document.querySelector('[data-queue-filter="endpoint"]');
  const applyEndpoint = () => { queueFilter.endpoint = endpointInput.value; renderQueue(); };
  document.querySelector('[data-queue-apply]').addEventListener('click', applyEndpoint);
  endpointInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') applyEndpoint(); });
  endpointInput.addEventListener('search', applyEndpoint);
  document.querySelector('[data-queue-refresh]').addEventListener('click', () => Portal.lazy.reload('queue'));
  Portal.lazy.register('queue', { fetch: () => Portal.request(deliveries), render: renderQueue });
})();
