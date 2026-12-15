/*
 * Dashboard chrome shared by every internal page: sidebar, mobile top bar, Test-mode strip, ⌘K palette.
 * Pages declare <body data-page="id"> and an empty <div class="app" data-app><div class="main">…</div></div>.
 * The nav below is the single source of truth for sidebar items and page files.
 * Load after icons.js and dom.js, before components.js and shell.js.
 */
(function () {
  'use strict';

  const Portal = window.Portal;
  const { el, iconEl } = Portal;

  const NAV = {
    primary: [
      { id: 'overview', label: 'Overview', icon: 'home', href: 'overview.html' },
      { group: 'payments', label: 'Payments', icon: 'payments', children: [
        { id: 'transactions', label: 'Transactions', href: 'transactions.html' },
        { id: 'payment-links', label: 'Payment Links', href: 'payment-links.html' },
        { id: 'checkout-design', label: 'Checkout', href: 'checkout-design.html' },
        { id: 'payouts', label: 'Payouts', href: 'payouts.html' },
        { id: 'refunds', label: 'Refunds', href: 'refunds.html' },
        { id: 'sandbox', label: 'Payment Sandbox', href: 'sandbox.html' },
      ] },
      { group: 'cards', label: 'Card program', icon: 'cards', children: [
        { id: 'card-program-axys', label: 'Axys cards', href: 'card-program.html?issuer=Axys' },
        { id: 'card-program-hypercard', label: 'Hypercard', href: 'card-program.html?issuer=Hypercard' },
        { id: 'card-program-interlace', label: 'Interlace', href: 'card-program.html?issuer=Interlace' },
        { id: 'cardholders', label: 'Cardholders', href: 'cardholders.html' },
        { id: 'card-orders', label: 'Card orders', href: 'card-orders.html' },
        { id: 'issuers', label: 'Issuers', href: 'issuers.html' },
      ] },
      { id: 'balance', label: 'Partner Balance', icon: 'payout', href: 'balance.html' },
      { id: 'reports', label: 'Reports', icon: 'reports', href: 'reports.html' },
    ],
    developers: [
      { id: 'api-keys', label: 'API keys', icon: 'key', href: 'api-keys.html' },
      { id: 'webhooks', label: 'Webhooks', icon: 'webhook', href: 'webhooks.html' },
      { id: 'event-logs', label: 'Event logs', icon: 'logs', href: 'event-logs.html' },
      { id: 'docs', label: 'Docs', icon: 'docs', href: 'docs.html' },
    ],
    footer: [
      { id: 'team', label: 'Invite your team', icon: 'invite', href: 'team.html' },
      { id: 'settings', label: 'Settings', icon: 'settings', href: 'settings.html' },
      { id: 'support', label: 'Contact support', icon: 'support', href: 'support.html' },
    ],
  };
  Portal.nav = NAV;

  // The Card program page serves all three issuers; its sidebar entry follows ?issuer= (Axys when missing or unknown).
  const programIssuer = () => {
    const name = (new URLSearchParams(window.location.search).get('issuer') || '').toLowerCase();
    return ['axys', 'hypercard', 'interlace'].includes(name) ? name : 'axys';
  };
  const current = document.body.dataset.page === 'card-program' ? `card-program-${programIssuer()}` : document.body.dataset.page;
  const app = document.querySelector('[data-app]');
  const main = app?.querySelector('.main');
  if (!app || !main) return;

  const label = (text) => el('span', { className: 'nav__label', text });

  function link(item, { withIcon = true } = {}) {
    return el('a', { className: 'nav__item', attrs: { href: item.href, 'aria-current': item.id === current ? 'page' : false, 'data-tooltip': item.label } },
      [withIcon && item.icon && iconEl(item.icon), label(item.label)]);
  }

  function group(item) {
    const id = `group-${item.group}`;
    const containsCurrent = item.children.some((c) => c.id === current);
    const open = containsCurrent || (item.group === 'payments' && current === 'overview');
    return [
      el('button', { className: 'nav__item', attrs: { type: 'button', 'data-disclosure': '', 'aria-expanded': String(open), 'aria-controls': id, 'data-tooltip': item.label } },
        [iconEl(item.icon), label(item.label), iconEl('chevron-down', 'nav__chevron')]),
      el('div', { className: 'nav__group', attrs: { id } }, [el('div', { className: 'nav' }, item.children.map((c) => link(c, { withIcon: false })))]),
    ];
  }

  const logo = el('a', { className: 'sidebar__logo', attrs: { href: 'overview.html', 'aria-label': 'Digital Assets Center, go to Overview' } }, [
    el('span', { className: 'logo', attrs: { 'aria-hidden': 'true' } }, [
      el('span', { className: 'logo__word' }, [el('span', { className: 'logo__bold', text: 'DIGITAL ASSETS' }), el('span', { className: 'logo__light', text: 'CENTER' })]),
    ]),
    el('span', { className: 'logo-mark', text: 'D', attrs: { 'aria-hidden': 'true' } }),
  ]);
  async function confirmLogout() {
    const ok = await Portal.confirm({ title: 'Log out?', message: 'Are you sure you want to log out of the Partner Portal?', confirmLabel: 'Log out', cancelLabel: 'Stay signed in', tone: 'danger' });
    if (ok) window.location.assign('login.html');
  }

  const sidebar = el('aside', { className: 'sidebar', attrs: { 'aria-label': 'Main' } }, [
    el('div', { className: 'sidebar__brand' }, [el('div', { className: 'sidebar__id' }, [logo])]),
    el('div', { className: 'sidebar__scroll' }, [
      el('nav', { className: 'nav', attrs: { 'aria-label': 'Primary' } }, NAV.primary.flatMap((item) => (item.group ? group(item) : [link(item)]))),
      el('p', { className: 'nav__section', text: 'Developers' }),
      el('nav', { className: 'nav', attrs: { 'aria-label': 'Developers' } }, NAV.developers.flatMap((item) => (item.group ? group(item) : [link(item)]))),
    ]),
    el('div', { className: 'sidebar__foot' }, [
      ...NAV.footer.map((item) => link(item)),
      el('div', { className: 'user' }, [
        el('span', { className: 'user__avatar', text: 'P', attrs: { 'aria-hidden': 'true' } }),
        el('span', { className: 'user__name', text: 'pocket@pocket.com' }),
        el('button', { className: 'btn btn--ghost btn--icon btn--sm', attrs: { type: 'button', 'aria-label': 'Log out', title: 'Log out' }, on: { click: confirmLogout } }, [iconEl('logout')]),
      ]),
    ]),
  ]);

  /* App bar: breadcrumbs (section › page), search, Test mode, New payment ------------------ */
  function crumbTrail() {
    const groups = (list) => list.filter((i) => i.group).map((g) => [g.label, g.children]);
    const sections = [['Home', NAV.primary.filter((i) => !i.group)], ...groups(NAV.primary), ['Developers', NAV.developers.filter((i) => !i.group)], ...groups(NAV.developers), ['Account', NAV.footer]];
    for (const [section, items] of sections) {
      const item = items.find((i) => i.id === current);
      if (item) return { section, page: item.id === 'team' ? 'Team' : item.label };
    }
    return { section: 'Home', page: document.querySelector('h1')?.textContent.trim() || 'Portal' };
  }
  const trail = crumbTrail();
  const appbar = el('header', { className: 'appbar' }, [
    el('button', { className: 'btn btn--ghost btn--icon appbar__toggle', attrs: { type: 'button', 'data-sidebar-toggle': '', 'aria-label': 'Toggle sidebar' } }, [iconEl('sidebar'), iconEl('menu')]),
    el('nav', { className: 'crumbs', attrs: { 'aria-label': 'Breadcrumb' } }, [
      el('a', { className: 'crumbs__parent', text: trail.section, attrs: { href: 'overview.html' } }),
      iconEl('chevron-right'),
      el('span', { text: trail.page, attrs: { 'aria-current': 'page' } }),
    ]),
    el('span', { className: 'appbar__spacer' }),
    el('button', { className: 'search-trigger', attrs: { type: 'button', 'data-command-open': '', 'aria-label': 'Search (Ctrl or Command K)' } }, [iconEl('search'), el('span', { text: 'Search payments, pages…' }), el('span', { className: 'kbd', text: '⌘K', attrs: { 'aria-hidden': 'true' } })]),
    el('button', { className: 'env-toggle', attrs: { type: 'button', role: 'switch', 'aria-checked': 'false', 'data-env-toggle': '', 'aria-label': 'Test mode' } }, [
      el('span', { className: 'switch', attrs: { 'aria-hidden': 'true' } }),
      el('span', { className: 'env-toggle__label' }, [el('span', { className: 'env-toggle__long', text: 'Test mode' }), el('span', { className: 'env-toggle__short', text: 'Test' })]),
    ]),
    el('button', { className: 'btn btn--neutral btn--sm btn--icon new-payment', attrs: { type: 'button', 'data-create-payment': '', 'aria-label': 'New payment' } }, [iconEl('plus')]),
  ]);
  const envStrip = el('div', { className: 'env-strip', attrs: { role: 'status' } }, [iconEl('alert'), 'Test mode: test data only. No real money moves.']);

  const palette = el('dialog', { className: 'dialog cmd', attrs: { id: 'command-palette', 'aria-label': 'Search' } }, [
    el('div', { className: 'cmd__search' }, [
      iconEl('search'),
      el('input', { className: 'cmd__input', attrs: { type: 'text', placeholder: 'Search payments, pages and actions', 'aria-label': 'Search', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'cmd-list', autocomplete: 'off', spellcheck: 'false', maxlength: '80' } }),
      el('span', { className: 'kbd', text: 'Esc' }),
    ]),
    el('div', { className: 'cmd__list', attrs: { id: 'cmd-list', role: 'listbox' } }),
  ]);

  /* Phone tab bar (PWA style): four sections plus More, which opens the full menu. */
  const sectionOf = (id) => {
    if (id === 'overview') return 'home';
    if (NAV.primary.find((g) => g.group === 'payments').children.some((c) => c.id === id)) return 'payments';
    if (NAV.primary.find((g) => g.group === 'cards').children.some((c) => c.id === id)) return 'cards';
    if (NAV.developers.flatMap((d) => d.children || [d]).some((d) => d.id === id)) return 'developers';
    return 'more';
  };
  const TABS = [
    { id: 'home', label: 'Overview', icon: 'home', href: 'overview.html' },
    { id: 'payments', label: 'Payments', icon: 'payments', href: 'transactions.html' },
    { id: 'cards', label: 'Cards', icon: 'cards', href: 'cardholders.html' },
    { id: 'developers', label: 'Developers', icon: 'code', href: 'api-keys.html' },
  ];
  const activeTab = sectionOf(current);
  const tabbar = el('nav', { className: 'tabbar', attrs: { 'aria-label': 'Sections' } }, [
    ...TABS.map((t) => el('a', { className: 'tabbar__item', attrs: { href: t.href, 'aria-current': t.id === activeTab ? 'page' : false } }, [iconEl(t.icon), el('span', { text: t.label })])),
    el('button', { className: 'tabbar__item', attrs: { type: 'button', 'data-nav-more': '', 'aria-current': activeTab === 'more' ? 'page' : false } }, [iconEl('menu'), el('span', { text: 'More' })]),
  ]);
  tabbar.querySelector('[data-nav-more]').addEventListener('click', () => Portal.setNavOpen?.(true));

  app.prepend(el('div', { className: 'scrim', attrs: { 'data-nav-close': '' } }), sidebar);
  app.appendChild(tabbar);
  main.prepend(appbar, envStrip);
  document.body.appendChild(palette);
})();
