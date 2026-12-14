/*
 * Safe DOM building and formatting helpers shared by dashboard pages.
 * Never uses innerHTML: text always goes through textContent.
 */
(function () {
  'use strict';

  const Portal = window.Portal;

  /**
   * el('div', { className, text, attrs, on, dataset }, [children])
   * Children may be Nodes, strings (become text nodes), or falsy (skipped).
   */
  function el(tag, options = {}, children = []) {
    const node = document.createElement(tag);
    const { className, text, attrs, on, dataset } = options;
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    if (attrs) Object.entries(attrs).forEach(([k, v]) => { if (v !== false && v !== undefined && v !== null) node.setAttribute(k, v === true ? '' : String(v)); });
    if (dataset) Object.entries(dataset).forEach(([k, v]) => { node.dataset[k] = String(v); });
    if (on) Object.entries(on).forEach(([type, handler]) => node.addEventListener(type, handler));
    children.forEach((child) => {
      if (child === null || child === undefined || child === false) return;
      node.appendChild(typeof child === 'string' || typeof child === 'number' ? document.createTextNode(String(child)) : child);
    });
    return node;
  }

  /** Icon element with optional extra class. */
  function icon(name, className) {
    const svg = Portal.icon(name);
    if (svg && className) svg.classList.add(className);
    return svg;
  }

  /** Button helper: btn('Export', { variant: 'primary', size: 'sm', icon: 'download', onClick }) */
  function btn(label, { variant, size, iconName, onClick, attrs = {}, iconOnly = false } = {}) {
    const classes = ['btn', variant && `btn--${variant}`, size && `btn--${size}`, iconOnly && 'btn--icon'].filter(Boolean).join(' ');
    const children = [iconName && icon(iconName), !iconOnly && label].filter(Boolean);
    return el('button', { className: classes, attrs: { type: 'button', ...(iconOnly ? { 'aria-label': label } : {}), ...attrs }, on: onClick ? { click: onClick } : undefined }, children);
  }

  /** Status badge: badge('paid') → <span class="badge badge--success">Paid</span> */
  const STATUS_TONE = {
    paid: 'success', active: 'success', connected: 'success', delivered: 'success', succeeded: 'success', approved: 'success', verified: 'success', completed: 'success', shipped: 'success', ready: 'success', open: 'info',
    pending: 'warning', awaiting_approval: 'warning', mismatch: 'danger', matched: 'success', resolved: 'success', processing: 'warning', review: 'warning', retrying: 'warning', invited: 'warning', awaiting: 'warning', in_transit: 'warning', needs_scope: 'warning', generating: 'warning',
    failed: 'danger', revoked: 'danger', rejected: 'danger', dead: 'danger', disconnected: 'danger', frozen: 'info', refunded: 'info', partially_refunded: 'info', expired: 'danger', blocked: 'danger',
    needs_attention: 'danger', awaiting_payment: 'warning', in_progress: 'info', in_review: 'warning', error: 'danger', returned: 'danger',
    paid_late: 'success', pending_approval: 'warning', sent: 'info', dead_letter: 'danger',
    cancelled: '', disabled: '', closed: '', draft: '',
    // Card program: enrolments, orders, cards (pages/js/data/cards.js)
    under_review: 'warning', compliance_decline: 'danger', admin_decline: 'danger', suspended: 'danger', offboarded: '', not_enrolled: '',
    detected: 'warning', window_closed: 'warning', stalled: 'danger', not_activated: 'warning', on_hold: 'danger', submitted: 'warning',
  };
  const humanize = (s) => String(s).replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
  function badge(status, label) {
    const tone = STATUS_TONE[status];
    return el('span', { className: `badge${tone ? ` badge--${tone}` : ''}`, text: label || humanize(status) });
  }

  /** Copyable monospace identifier (same markup as Overview). */
  function copyable(value, { mono = true, label = 'Copy' } = {}) {
    const button = el('button', { className: 'copy__btn', attrs: { type: 'button', 'data-copy': value, 'aria-label': `${label} ${value}` } }, [icon('copy', 'icon-copy'), icon('check', 'icon-check')]);
    return el('span', { className: 'copy' }, [el('span', { className: mono ? 'u-mono' : '', text: value }), button]);
  }

  /**
   * Round person photo with an initials fallback: avatar({ src, name, size: 'sm' | 'md' | 'lg' }).
   * Decorative (aria-hidden): always show the person's name next to it. If the image fails, the initials stay.
   */
  const AVATAR_SIZES = ['sm', 'md', 'lg'];
  function avatar({ src, name = '', size = 'md' } = {}) {
    const initials = String(name).split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join('');
    const node = el('span', { className: `avatar avatar--${AVATAR_SIZES.includes(size) ? size : 'md'}`, attrs: { 'aria-hidden': 'true' } }, [
      el('span', { className: 'avatar__initials', text: initials || '?' }),
    ]);
    if (src) {
      const img = el('img', { className: 'avatar__img', attrs: { src, alt: '', loading: 'lazy', decoding: 'async', draggable: 'false' } });
      img.addEventListener('error', () => img.remove(), { once: true });
      node.appendChild(img);
    }
    return node;
  }

  /* Formatting ------------------------------------------------------------------ */
  const fmt = {
    money: (value) => Number(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    count: (value) => Number(value).toLocaleString('en-US'),
    date: (iso) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }),
    dateTime: (iso) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' }),
    time: (iso) => new Date(iso).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZone: 'UTC' }),
    relative(iso, now = Date.UTC(2026, 10, 27, 12)) {
      const mins = Math.round((now - new Date(iso).getTime()) / 60000);
      if (mins < 1) return 'just now';
      if (mins < 60) return `${mins} min ago`;
      const hours = Math.round(mins / 60);
      if (hours < 24) return `${hours} h ago`;
      const days = Math.round(hours / 24);
      return days === 1 ? 'yesterday' : `${days} days ago`;
    },
    humanize,
  };

  /** Pretty-prints JSON into a <pre> with token colouring, using text nodes only. */
  function jsonBlock(value) {
    const pre = el('pre');
    const text = JSON.stringify(value, null, 2);
    const pattern = /("(?:\\.|[^"\\])*")(\s*:)?|\b(-?\d+(?:\.\d+)?)\b|\b(true|false|null)\b/g;
    let last = 0;
    text.replace(pattern, (match, str, colon, num, lit, index) => {
      if (index > last) pre.appendChild(document.createTextNode(text.slice(last, index)));
      if (str) {
        pre.appendChild(el('span', { className: colon ? 'code__key' : 'code__str', text: str }));
        if (colon) pre.appendChild(document.createTextNode(colon));
      } else {
        pre.appendChild(el('span', { className: 'code__num', text: num || lit }));
      }
      last = index + match.length;
      return match;
    });
    pre.appendChild(document.createTextNode(text.slice(last)));
    return pre;
  }

  /** Code panel with a header label and a copy button. */
  function codePanel(label, content) {
    const isString = typeof content === 'string';
    const raw = isString ? content : JSON.stringify(content, null, 2);
    const copyBtn = el('button', { className: 'btn btn--ghost btn--sm', attrs: { type: 'button', 'data-copy': raw, 'aria-label': `Copy ${label}` } }, [icon('copy'), 'Copy']);
    return el('div', { className: 'code' }, [
      el('div', { className: 'code__head' }, [el('span', { text: label }), copyBtn]),
      isString ? el('pre', { text: content }) : jsonBlock(content),
    ]);
  }

  /** Simulated API latency for prototype data. Replace with fetch() when wiring the backend. */
  const request = (value, { delay = 300 + Math.random() * 450, fail = false } = {}) =>
    new Promise((resolve, reject) => window.setTimeout(() => (fail ? reject(new Error('Request failed')) : resolve(value)), delay));

  /* Countries: ISO-2 code, name, dialling code and ISO-3 code. Flags are emoji from the ISO code (no image requests). */
  const COUNTRIES = [
    ['AE', 'United Arab Emirates', '+971', 'ARE'], ['SA', 'Saudi Arabia', '+966', 'SAU'], ['QA', 'Qatar', '+974', 'QAT'], ['KW', 'Kuwait', '+965', 'KWT'],
    ['BH', 'Bahrain', '+973', 'BHR'], ['OM', 'Oman', '+968', 'OMN'], ['EG', 'Egypt', '+20', 'EGY'], ['JO', 'Jordan', '+962', 'JOR'],
    ['LB', 'Lebanon', '+961', 'LBN'], ['MA', 'Morocco', '+212', 'MAR'], ['TR', 'Türkiye', '+90', 'TUR'], ['GB', 'United Kingdom', '+44', 'GBR'],
    ['IE', 'Ireland', '+353', 'IRL'], ['DE', 'Germany', '+49', 'DEU'], ['AT', 'Austria', '+43', 'AUT'], ['CH', 'Switzerland', '+41', 'CHE'],
    ['FR', 'France', '+33', 'FRA'], ['ES', 'Spain', '+34', 'ESP'], ['IT', 'Italy', '+39', 'ITA'], ['NL', 'Netherlands', '+31', 'NLD'],
    ['PL', 'Poland', '+48', 'POL'], ['SE', 'Sweden', '+46', 'SWE'], ['US', 'United States', '+1', 'USA'], ['CA', 'Canada', '+1', 'CAN'],
    ['BR', 'Brazil', '+55', 'BRA'], ['MX', 'Mexico', '+52', 'MEX'], ['IN', 'India', '+91', 'IND'], ['PK', 'Pakistan', '+92', 'PAK'],
    ['SG', 'Singapore', '+65', 'SGP'], ['MY', 'Malaysia', '+60', 'MYS'], ['ID', 'Indonesia', '+62', 'IDN'], ['PH', 'Philippines', '+63', 'PHL'],
    ['JP', 'Japan', '+81', 'JPN'], ['KR', 'South Korea', '+82', 'KOR'], ['HK', 'Hong Kong', '+852', 'HKG'], ['AU', 'Australia', '+61', 'AUS'],
    ['NG', 'Nigeria', '+234', 'NGA'], ['KE', 'Kenya', '+254', 'KEN'], ['ZA', 'South Africa', '+27', 'ZAF'],
  ];
  const flagEmoji = (code) => String(code).toUpperCase().replace(/[A-Z]/g, (c) => String.fromCodePoint(0x1f1a5 + c.charCodeAt(0)));
  function flag(code) { return el('span', { className: 'flag', text: flagEmoji(code), attrs: { role: 'img', 'aria-label': (COUNTRIES.find((c) => c[0] === code) || [code, code])[1] } }); }
  const countries = COUNTRIES.map(([code, name, dial, iso3]) => ({ code, name, dial, iso3, flag: flagEmoji(code) }));

  /**
   * <option>s for a country or dialling-code select: flag + name, or flag + dial code with the
   * country name as a searchable hint. The value is always the ISO-2 code.
   */
  const countryOptions = ({ dial = false, selected = '', placeholder = '' } = {}) => [
    placeholder ? el('option', { text: placeholder, attrs: { value: '' } }) : null,
    ...countries.map((c) => el('option', {
      text: dial ? c.dial : c.name,
      attrs: { value: c.code, selected: c.code === selected, 'data-flag': c.code, 'data-hint': dial ? c.name : c.iso3 },
    })),
  ].filter(Boolean);

  Object.assign(Portal, { flag, flagEmoji, countries, countryOptions, el, iconEl: icon, btn, badge, copyable, avatar, fmt, jsonBlock, codePanel, request });
})();
