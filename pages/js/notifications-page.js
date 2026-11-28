/*
 * Notifications page: every notification grouped by day, filterable, with mark-as-read and delete.
 * Uses Portal.notifications (notifications.js) as the single source of truth, so the header bell stays in sync.
 */
(function () {
  'use strict';

  const Portal = window.Portal;
  const { el, iconEl } = Portal;
  const $ = (s) => document.querySelector(s);
  const NOW = Date.UTC(2026, 10, 27, 12);
  const state = { filter: 'all', hidden: new Set() };
  const list = $('[data-notif-list]');

  function visible() {
    return Portal.notifications.all().filter((n) => !state.hidden.has(n.id)
      && (state.filter === 'all' || (state.filter === 'unread' ? !n.read : n.group === state.filter)));
  }

  function dayLabel(iso) {
    const days = Math.floor((NOW - new Date(iso).getTime()) / 86400000);
    return days === 0 ? 'Today' : days === 1 ? 'Yesterday' : 'Earlier';
  }

  function row(n) {
    const menu = Portal.menu.button(() => [
      n.read
        ? { label: 'Mark as unread', icon: 'mail', onSelect: () => Portal.notifications.setRead(n.id, false) }
        : { label: 'Mark as read', icon: 'check', onSelect: () => Portal.notifications.setRead(n.id, true) },
      { label: 'Delete', icon: 'trash', tone: 'danger', onSelect: () => { state.hidden.add(n.id); render(); Portal.toast('Notification deleted'); } },
    ], 'Notification actions');
    return el('div', { className: 'notif-row', attrs: { role: 'listitem' } }, [Portal.notificationItem(n), menu]);
  }

  function render() {
    const items = visible();
    const all = Portal.notifications.all().filter((n) => !state.hidden.has(n.id));
    $('[data-notif-count="all"]').textContent = String(all.length);
    $('[data-notif-count="unread"]').textContent = String(all.filter((n) => !n.read).length);
    $('[data-mark-all]').disabled = !all.some((n) => !n.read);
    if (!items.length) {
      list.replaceChildren(el('div', { className: 'empty' }, [
        el('span', { className: 'empty__icon' }, [iconEl('bell')]),
        el('p', { className: 'empty__title', text: state.filter === 'unread' ? 'You’re all caught up' : 'No notifications here' }),
        el('p', { className: 'empty__text', text: 'New alerts appear here and on the bell in the header.' }),
      ]));
      return;
    }
    const groups = new Map();
    items.forEach((n) => { const key = dayLabel(n.time); if (!groups.has(key)) groups.set(key, []); groups.get(key).push(n); });
    list.replaceChildren(...[...groups].map(([label, group]) => el('section', { className: 'notif-group' }, [
      el('h2', { className: 'notif-group__title', text: label }),
      el('div', { className: 'notif-list', attrs: { role: 'list' } }, group.map(row)),
    ])));
    Portal.animateSwap(list);
  }

  $('[data-notif-filter]').addEventListener('segmented:change', (event) => { state.filter = event.detail.value; render(); });
  $('[data-mark-all]').addEventListener('click', () => { Portal.notifications.markAll(); Portal.toast('All notifications marked as read'); });
  Portal.notifications.onChange(render);
  Portal.lazy.register('notifications', { fetch: () => Portal.request(null), render });
})();
