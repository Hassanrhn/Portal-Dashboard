/*
 * Notifications: sample data, read state, the header bell and its panel.
 * The bell rings (animated) while there is anything unread. Clicking it opens a panel
 * (a dropdown on desktop, a bottom sheet on phones) with the latest items and a link to notifications.html.
 * Read state is a UI preference kept in this browser (Portal.store). Replace NOTIFICATIONS with GET /notifications.
 */
(function () {
  'use strict';

  const Portal = window.Portal;
  const { el, iconEl, fmt } = Portal;
  const NOW = Date.UTC(2026, 10, 27, 12);
  const ago = (minutes) => new Date(NOW - minutes * 60000).toISOString();

  const NOTIFICATIONS = [
    { id: 'ntf_01', group: 'payments', icon: 'payout', tone: 'warning', title: 'Payout awaiting approval', text: 'po_0b4d5859c0 · 2,400.00 USDT to a TRC20 wallet needs a second admin.', time: ago(18), href: 'payouts.html?payout=po_0b4d5859c0' },
    { id: 'ntf_02', group: 'developers', icon: 'webhook', tone: 'danger', title: 'Webhook endpoint failing', text: 'Staging order service: 5 attempts failed, 1 event dead-lettered.', time: ago(45), href: 'webhooks.html' },
    { id: 'ntf_03', group: 'developers', icon: 'zap', tone: 'danger', title: 'API requests at 93% of this month’s quota', text: '18.6k of 20.0k used. Requests are rejected with 429 at the limit.', time: ago(70), href: 'api-keys.html' },
    { id: 'ntf_04', group: 'payments', icon: 'alert', tone: 'warning', title: 'Success rate dropped to 32.7%', text: 'Below your 90% alert threshold over the last hour.', time: ago(130), href: 'transactions.html?status=failed' },
    { id: 'ntf_05', group: 'payments', icon: 'x-circle', tone: 'danger', title: 'Payment failed', text: 'req_5d4410ee09 · 60.00 USD · card declined by issuer.', time: ago(1050), href: 'transactions.html?payment=req_5d4410ee09' },
    { id: 'ntf_06', group: 'cards', icon: 'cards', tone: 'warning', title: 'Interlace needs the Cards scope', text: 'Create an API key with the CARDS scope to read cardholders and orders.', time: ago(1500), href: 'issuers.html' },
    { id: 'ntf_07', group: 'account', icon: 'invite', tone: '', title: 'New team member joined', text: 'finance@theorangecard.com accepted the invite as Finance.', time: ago(2900), href: 'team.html' },
    { id: 'ntf_08', group: 'payments', icon: 'download', tone: 'success', title: 'Export ready', text: 'transactions_2026-11-01_2026-11-26.csv is ready to download.', time: ago(4300), href: 'reports.html' },
    { id: 'ntf_09', group: 'account', icon: 'support', tone: '', title: 'Support replied to TKT-2041', text: 'Card payments declined since 10:00 UTC.', time: ago(4500), href: 'support.html' },
  ];
  const INITIALLY_READ = ['ntf_06', 'ntf_07', 'ntf_08', 'ntf_09'];

  /* Read state ------------------------------------------------------------------ */
  const readIds = () => {
    try { return new Set(JSON.parse(Portal.store.get('notifications-read') || 'null') || INITIALLY_READ); } catch { return new Set(INITIALLY_READ); }
  };
  const listeners = new Set();
  function save(ids) {
    Portal.store.set('notifications-read', JSON.stringify([...ids].filter((id) => NOTIFICATIONS.some((n) => n.id === id))));
    listeners.forEach((fn) => fn());
  }
  const api = {
    all: () => NOTIFICATIONS.map((n) => ({ ...n, read: readIds().has(n.id) })),
    unreadCount: () => NOTIFICATIONS.filter((n) => !readIds().has(n.id)).length,
    setRead(id, read = true) { const ids = readIds(); if (read) ids.add(id); else ids.delete(id); save(ids); },
    markAll() { save(new Set(NOTIFICATIONS.map((n) => n.id))); },
    onChange(fn) { listeners.add(fn); },
  };
  Portal.notifications = api;

  /** One notification row; used by the panel and the full page. */
  Portal.notificationItem = function notificationItem(n, { compact = false } = {}) {
    const link = el('a', { className: `notif${n.read ? '' : ' is-unread'}${compact ? ' notif--compact' : ''}`, attrs: { href: n.href } }, [
      el('span', { className: `notif__icon${n.tone ? ` notif__icon--${n.tone}` : ''}`, attrs: { 'aria-hidden': 'true' } }, [iconEl(n.icon)]),
      el('span', { className: 'notif__body' }, [
        el('span', { className: 'notif__title', text: n.title }),
        el('span', { className: 'notif__text', text: n.text }),
        el('span', { className: 'notif__time', text: fmt.relative(n.time, NOW) }),
      ]),
      n.read ? null : el('span', { className: 'notif__dot', attrs: { 'aria-label': 'Unread' } }),
    ]);
    link.addEventListener('click', () => api.setRead(n.id, true));
    return link;
  };

  /* Bell + panel --------------------------------------------------------------------- */
  const appbar = document.querySelector('.appbar');
  if (!appbar) return;
  const count = el('span', { className: 'bell__count', attrs: { 'aria-hidden': 'true' } });
  const bell = el('button', { className: 'btn btn--ghost btn--icon bell', attrs: { type: 'button', 'aria-haspopup': 'dialog', 'aria-expanded': 'false' } }, [iconEl('bell'), count]);
  appbar.querySelector('.env-toggle')?.before(bell);

  function syncBell() {
    const unread = api.unreadCount();
    count.textContent = unread > 9 ? '9+' : String(unread);
    count.hidden = unread === 0;
    bell.classList.toggle('has-unread', unread > 0);
    bell.setAttribute('aria-label', unread ? `Notifications, ${unread} unread` : 'Notifications');
  }
  api.onChange(syncBell);
  syncBell();

  let panel = null;
  const isPhone = () => window.matchMedia('(max-width: 600px)').matches;

  function panelContent() {
    const items = api.all().slice(0, 6);
    return [
      el('div', { className: 'notif-list', attrs: { role: 'list' } }, items.map((n) => el('div', { attrs: { role: 'listitem' } }, [Portal.notificationItem(n, { compact: true })]))),
    ];
  }

  function closePanel() {
    if (!panel) return;
    panel.remove();
    panel = null;
    bell.setAttribute('aria-expanded', 'false');
  }

  function openPanel() {
    if (isPhone()) {
      const sheet = Portal.drawer.open({
        title: 'Notifications',
        subtitle: api.unreadCount() ? `${api.unreadCount()} unread` : 'You’re all caught up',
        body: panelContent(),
        footer: [
          Portal.btn('Mark all as read', { onClick: () => { api.markAll(); sheet.setBody(panelContent()); } }),
          el('a', { className: 'btn btn--primary', attrs: { href: 'notifications.html' } }, ['View all']),
        ],
      });
      return;
    }
    if (panel) { closePanel(); return; }
    const markAll = Portal.btn('Mark all as read', { variant: 'ghost', size: 'sm', onClick: () => { api.markAll(); body.replaceChildren(...panelContent()); Portal.animateSwap(body); } });
    const body = el('div', { className: 'notif-panel__body' }, panelContent());
    panel = el('div', { className: 'menu notif-panel', attrs: { role: 'dialog', 'aria-label': 'Notifications' } }, [
      el('div', { className: 'notif-panel__head' }, [el('p', { className: 'notif-panel__title', text: 'Notifications' }), markAll]),
      body,
      el('a', { className: 'notif-panel__all', attrs: { href: 'notifications.html' } }, ['View all notifications', iconEl('arrow-right')]),
    ]);
    Portal.showOnTop(panel);
    const box = bell.getBoundingClientRect();
    panel.style.setProperty('top', `${box.bottom + 8}px`);
    panel.style.setProperty('left', `${Math.max(8, Math.min(box.right - panel.offsetWidth, window.innerWidth - panel.offsetWidth - 8))}px`);
    bell.setAttribute('aria-expanded', 'true');
    panel.querySelector('a, button')?.focus();
  }

  bell.addEventListener('click', (event) => { event.stopPropagation(); openPanel(); });
  document.addEventListener('click', (event) => { if (panel && !panel.contains(event.target)) closePanel(); });
  document.addEventListener('keydown', (event) => { if (panel && event.key === 'Escape') { closePanel(); bell.focus(); } });
  window.addEventListener('resize', closePanel);
})();
