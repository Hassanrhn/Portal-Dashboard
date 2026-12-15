/*
 * Behaviour for design-system components. Each initialiser is idempotent and driven by data attributes:
 *   [data-segmented]          segmented control (emits "segmented:change" with detail.value)
 *   [data-disclosure]         button toggling the element named by aria-controls
 *   [data-switch]             generic role="switch" button
 *   [data-copy="text"]        copies text, swaps icon to a check
 *   [data-dialog-open="id"]   opens <dialog id>; [data-dialog-close] closes the nearest dialog
 *   [data-progress="0-100"]   progress fill width
 *   Portal.toast(message)     transient confirmation
 * DOM is only ever built with createElement/textContent.
 */
(function () {
  'use strict';

  const Portal = window.Portal;
  const $$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));
  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Toast ---------------------------------------------------------------- */
  let toastRegion;
  Portal.toast = function toast(message, { icon = 'check-circle', duration = 2400 } = {}) {
    if (!toastRegion) {
      toastRegion = document.createElement('div');
      toastRegion.className = 'toast-region';
      toastRegion.setAttribute('role', 'status');
      toastRegion.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastRegion);
    }
    const toastEl = document.createElement('div');
    toastEl.className = 'toast';
    const svg = Portal.icon(icon);
    if (svg) toastEl.appendChild(svg);
    const text = document.createElement('span');
    text.textContent = String(message);
    toastEl.appendChild(text);
    toastRegion.appendChild(toastEl);
    while (toastRegion.children.length > 3) toastRegion.firstElementChild.remove();
    window.setTimeout(() => {
      toastEl.classList.add('is-leaving');
      toastEl.addEventListener('animationend', () => toastEl.remove(), { once: true });
    }, duration);
  };

  /* Segmented control ------------------------------------------------------ */
  function initSegmented(group) {
    if (group.dataset.ready) return;
    group.dataset.ready = 'true';
    const options = $$('.segmented__option', group);
    const indicator = document.createElement('span');
    indicator.className = 'segmented__indicator';
    indicator.setAttribute('aria-hidden', 'true');
    group.prepend(indicator);

    const place = () => {
      const active = options.find((o) => o.getAttribute('aria-checked') === 'true') || options[0];
      indicator.style.width = `${active.offsetWidth}px`;
      indicator.style.transform = `translateX(${active.offsetLeft}px)`;
    };

    const select = (option, { emit = true } = {}) => {
      options.forEach((o) => {
        const on = o === option;
        o.setAttribute('aria-checked', String(on));
        o.tabIndex = on ? 0 : -1;
      });
      place();
      if (emit) group.dispatchEvent(new CustomEvent('segmented:change', { bubbles: true, detail: { value: option.dataset.value } }));
    };

    options.forEach((option, index) => {
      option.addEventListener('click', () => select(option));
      option.addEventListener('keydown', (event) => {
        const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
        if (!step) return;
        event.preventDefault();
        const next = options[(index + step + options.length) % options.length];
        next.focus();
        select(next);
      });
    });

    const initial = options.find((o) => o.getAttribute('aria-checked') === 'true') || options[0];
    select(initial, { emit: false });
    new ResizeObserver(place).observe(group);
    document.fonts?.ready.then(place);
    requestAnimationFrame(() => group.classList.add('is-ready'));
    group.portalSelect = (value) => {
      const option = options.find((o) => o.dataset.value === value);
      if (option) select(option, { emit: false });
    };
  }

  /* Disclosure (nav groups, expandable rows) ------------------------------ */
  function initDisclosure(button) {
    if (button.dataset.ready) return;
    button.dataset.ready = 'true';
    const panel = document.getElementById(button.getAttribute('aria-controls'));
    if (!panel) return;
    const sync = () => {
      const open = button.getAttribute('aria-expanded') === 'true';
      panel.classList.toggle('is-open', open);
      panel.inert = !open;
    };
    button.addEventListener('click', () => {
      button.setAttribute('aria-expanded', String(button.getAttribute('aria-expanded') !== 'true'));
      sync();
    });
    sync();
  }

  /* Generic switch --------------------------------------------------------- */
  function initSwitch(button) {
    if (button.dataset.ready) return;
    button.dataset.ready = 'true';
    button.addEventListener('click', () => {
      const on = button.getAttribute('aria-checked') !== 'true';
      button.setAttribute('aria-checked', String(on));
      button.dispatchEvent(new CustomEvent('switch:change', { bubbles: true, detail: { checked: on } }));
    });
  }

  /** Clipboard write with a fallback for sandboxed frames where the async Clipboard API is blocked. */
  Portal.copyText = async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.setAttribute('aria-hidden', 'true');
      area.style.setProperty('position', 'fixed');
      area.style.setProperty('opacity', '0');
      (document.querySelector('dialog[open]') || document.body).appendChild(area);
      area.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch { ok = false; }
      area.parentNode.removeChild(area);
      return ok;
    }
  };

  /* Copy to clipboard: icon swaps to a green check (and a text button reads "Copied") for 1.6 s */
  document.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-copy]');
    if (!button) return;
    const value = button.dataset.copy;
    if (!(await Portal.copyText(value))) {
      Portal.toast('Copy is blocked in this browser. Select the text instead.', { icon: 'alert' });
      return;
    }
    // Never echo long values (secrets, URLs) on screen; data-copy-toast overrides the message.
    Portal.toast(button.dataset.copyToast || (value.length <= 40 ? `Copied ${value}` : 'Copied to clipboard'));
    if (button.classList.contains('is-copied')) return;
    const restore = [];
    if (!button.querySelector('.icon-check')) {
      const icon = button.querySelector('svg');
      const check = Portal.icon('check');
      check.classList.add('icon-check-inline');
      if (icon) { icon.replaceWith(check); restore.push(() => check.replaceWith(icon)); }
      const label = Array.from(button.childNodes).find((n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim());
      if (label) { const text = label.textContent; label.textContent = 'Copied'; restore.push(() => { label.textContent = text; }); }
    }
    button.classList.add('is-copied');
    window.setTimeout(() => { button.classList.remove('is-copied'); restore.forEach((fn) => fn()); }, 1600);
  });

  /* Dialog ------------------------------------------------------------------ */
  Portal.dialog = {
    open(dialog) {
      if (!dialog || dialog.open) return;
      dialog.showModal();
    },
    close(dialog) {
      if (!dialog || !dialog.open || dialog.classList.contains('is-closing')) return;
      if (reducedMotion()) { dialog.close(); return; }
      dialog.classList.add('is-closing');
      dialog.addEventListener('animationend', () => {
        dialog.classList.remove('is-closing');
        dialog.close();
      }, { once: true });
    },
  };
  document.addEventListener('click', (event) => {
    const opener = event.target.closest('[data-dialog-open]');
    if (opener) Portal.dialog.open(document.getElementById(opener.dataset.dialogOpen));
    const closer = event.target.closest('[data-dialog-close]');
    if (closer) Portal.dialog.close(closer.closest('dialog'));
    // Click on the backdrop (the dialog element itself, outside its content) closes it.
    if (event.target instanceof HTMLDialogElement && event.target.open) Portal.dialog.close(event.target);
  });
  document.addEventListener('cancel', (event) => {
    if (event.target instanceof HTMLDialogElement) { event.preventDefault(); Portal.dialog.close(event.target); }
  }, true);

  /* Boot -------------------------------------------------------------------- */
  Portal.initComponents = function initComponents(scope = document) {
    $$('[data-segmented]', scope).forEach(initSegmented);
    $$('[data-disclosure]', scope).forEach(initDisclosure);
    $$('[data-switch]', scope).forEach(initSwitch);
    $$('[data-progress]', scope).forEach((bar) => {
      const pct = Math.max(0, Math.min(100, Number(bar.dataset.progress) || 0));
      bar.style.setProperty('--value', `${pct}%`);
      const level = pct >= 90 ? 'danger' : pct >= 75 ? 'warning' : 'ok';
      bar.dataset.level = level;
      bar.closest('.meter')?.classList.toggle('is-danger', level === 'danger');
      bar.closest('.meter')?.classList.toggle('is-warning', level === 'warning');
    });
  };
  Portal.initComponents();

  /** Smoothly reveals content that was just replaced in place (drawer steps, explorer responses, filtered views). */
  Portal.animateSwap = function animateSwap(node) {
    if (!node) return;
    node.classList.remove('is-swapping');
    void node.offsetWidth; // restart the animation
    node.classList.add('is-swapping');
    node.addEventListener('animationend', () => node.classList.remove('is-swapping'), { once: true });
  };

  /** Puts a floating layer (menu, listbox, popover) in the browser top layer so it shows above open dialogs. */
  Portal.showOnTop = function showOnTop(node) {
    // An open modal dialog or drawer makes the rest of the page inert, so a list appended to <body>
    // would show but ignore clicks. Put it inside the top-most modal instead.
    const modal = Array.from(document.querySelectorAll('dialog[open]')).filter((d) => d.matches(':modal')).pop();
    (modal || document.body).appendChild(node);
    if (typeof node.showPopover === 'function') {
      node.popover = 'manual';
      node.showPopover();
    }
  };

  /**
   * One-line chip list with overflow (v2): chipList(items, { max, mono, title, render }).
   * Shows the first `max` items as chips and a "+n" chip. Hovering, focusing or clicking "+n"
   * opens a small list of the rest (Esc or a click elsewhere closes it). Items are strings,
   * or { text, title } objects. Use it wherever a cell or card could hold more chips than fit.
   */
  let openChipPop = null;
  function closeChipPop() {
    if (!openChipPop) return;
    openChipPop.pop.remove();
    openChipPop.button.setAttribute('aria-expanded', 'false');
    openChipPop = null;
  }
  Portal.chipList = function chipList(items, { max = 2, mono = false, title = 'More', className = '' } = {}) {
    const { el } = Portal;
    const norm = items.map((i) => (typeof i === 'string' ? { text: i } : i));
    const chip = (i) => el('span', { className: `chip${mono ? ' chip--mono' : ''}${i.className ? ` ${i.className}` : ''}`, text: i.text, attrs: { title: i.title || i.text } });
    const shown = norm.slice(0, max).map(chip);
    const rest = norm.slice(max);
    const wrap = el('span', { className: `chips chips--line ${className}`.trim() }, shown);
    if (!rest.length) return wrap;
    const popId = `chip-pop-${Math.random().toString(36).slice(2, 8)}`;
    const more = el('button', { className: 'chip chip--more', text: `+${rest.length}`, attrs: { type: 'button', 'aria-expanded': 'false', 'aria-controls': popId, 'aria-label': `${rest.length} more: ${rest.map((r) => r.text).join(', ')}` } });
    const open = () => {
      if (openChipPop?.button === more) return;
      closeChipPop();
      const pop = el('div', { className: 'chip-pop', attrs: { id: popId, role: 'tooltip' } }, [
        el('div', { className: 'chip-pop__title', text: `${title} (${rest.length})` }),
        el('ul', {}, rest.map((r) => el('li', { className: mono ? 'u-mono' : '', text: r.text }))),
      ]);
      Portal.showOnTop(pop);
      const box = more.getBoundingClientRect();
      const below = box.bottom + 6 + pop.offsetHeight <= window.innerHeight;
      pop.style.top = `${Math.max(8, below ? box.bottom + 6 : box.top - pop.offsetHeight - 6)}px`;
      pop.style.left = `${Math.max(8, Math.min(box.left, window.innerWidth - pop.offsetWidth - 8))}px`;
      more.setAttribute('aria-expanded', 'true');
      openChipPop = { pop, button: more, pinned: false };
    };
    more.addEventListener('mouseenter', open);
    more.addEventListener('focus', open);
    more.addEventListener('mouseleave', () => { if (openChipPop?.button === more && !openChipPop.pinned) closeChipPop(); });
    more.addEventListener('blur', () => { if (openChipPop?.button === more) closeChipPop(); });
    more.addEventListener('click', (event) => {
      event.stopPropagation(); // never opens the row's drawer
      if (openChipPop?.button === more && openChipPop.pinned) { closeChipPop(); return; }
      open();
      openChipPop.pinned = true;
    });
    wrap.appendChild(more);
    return wrap;
  };
  document.addEventListener('click', () => closeChipPop());
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && openChipPop) closeChipPop(); });
  window.addEventListener('scroll', () => closeChipPop(), true);

  /**
   * Small hover/focus tooltip: Portal.tip(node, text) shows `text` above `node` (below if there is
   * no room). Shown on top of drawers and dialogs, so it is never clipped by a table or a card.
   */
  let openTip = null;
  const hideTip = () => { openTip?.remove(); openTip = null; };
  Portal.tip = function tip(node, text) {
    const show = () => {
      hideTip();
      openTip = Portal.el('div', { className: 'tip', text, attrs: { role: 'tooltip' } });
      Portal.showOnTop(openTip);
      const box = node.getBoundingClientRect();
      const above = box.top - openTip.offsetHeight - 6 >= 8;
      openTip.style.top = `${above ? box.top - openTip.offsetHeight - 6 : box.bottom + 6}px`;
      openTip.style.left = `${Math.max(8, Math.min(box.left + box.width / 2 - openTip.offsetWidth / 2, window.innerWidth - openTip.offsetWidth - 8))}px`;
    };
    node.addEventListener('mouseenter', show);
    node.addEventListener('focusin', show);
    node.addEventListener('mouseleave', hideTip);
    node.addEventListener('focusout', hideTip);
    return node;
  };
  window.addEventListener('scroll', hideTip, true);

  /* Option icons: currencies get their mark or flag, issuers their card network, and known
     routes, methods, topics and roles a matching icon. Override with <option data-icon>, data-flag
     or data-img (an image path, e.g. an issuer logo). */
  const CURRENCY_FLAGS = { USD: 'US', AED: 'AE', EUR: 'EU', GBP: 'GB', SAR: 'SA' };
  const OPTION_ICONS = {
    usdt: 'usdt', usdc: 'usdc', visa: 'visa', mastercard: 'mastercard',
    crossmint: 'payments', forumpay: 'wallet', 'blockchain rail': 'link', card: 'payments', fiat_card: 'payments', crypto: 'wallet',
    trc20: 'link', erc20: 'link', polygon: 'link', virtual: 'zap', physical: 'cards',
    payments: 'payments', payouts: 'payout', refunds: 'refund', cards: 'cards', webhooks: 'webhook', 'api and keys': 'key', account: 'user', reports: 'reports',
    admin: 'shield', developer: 'code', finance: 'reports', viewer: 'eye',
    transactions: 'payments', fees: 'scale', 'card orders': 'truck', csv: 'file', json: 'code',
  };
  function optionIcon(option) {
    if (option.dataset.img) return Portal.el('img', { className: 'issuer-logo', attrs: { src: option.dataset.img, alt: '', width: '24', height: '15' } });
    if (option.dataset.flag) return Portal.flag?.(option.dataset.flag);
    if (option.dataset.icon) return Portal.icon(option.dataset.icon);
    const key = option.textContent.trim().toLowerCase();
    const code = (option.value || key).toUpperCase();
    if (CURRENCY_FLAGS[code]) return Portal.flag?.(CURRENCY_FLAGS[code]);
    const name = OPTION_ICONS[key] || OPTION_ICONS[String(option.value).toLowerCase()];
    if (!name) return null;
    const svg = Portal.icon(name);
    if (svg && ['visa', 'mastercard'].includes(name)) svg.classList.add('network-mark');
    return svg;
  }
  Portal.optionIcon = optionIcon;

  /* Custom select: replaces the OS dropdown with a listbox styled like our menus while the native
     <select> stays in the DOM (hidden) as the source of truth, so forms, validation and page code keep working.
     Lists of SEARCH_FROM options or more (or with data-search) get a search box; an option's
     data-hint is shown as muted text and is searchable too (e.g. the country name of a dial code).
     Opt out with data-native. */
  const SEARCH_FROM = 8;
  const nativeValue = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  Object.defineProperty(HTMLSelectElement.prototype, 'value', {
    configurable: true,
    get() { return nativeValue.get.call(this); },
    set(v) { nativeValue.set.call(this, v); this.dispatchEvent(new Event('portal:sync')); },
  });
  let openList = null;
  function closeList(focusButton = true) {
    if (!openList) return;
    const { list, button } = openList;
    list.remove();
    button.setAttribute('aria-expanded', 'false');
    if (focusButton) button.focus();
    openList = null;
  }
  function enhanceSelect(select) {
    if (select.dataset.enhanced || select.multiple || select.hasAttribute('data-native')) return;
    select.dataset.enhanced = 'true';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `${select.className} cselect`;
    button.setAttribute('aria-haspopup', 'listbox');
    button.setAttribute('aria-expanded', 'false');
    const label = document.createElement('span');
    label.className = 'cselect__label';
    button.appendChild(label);
    const sync = () => {
      const option = select.options[select.selectedIndex];
      label.replaceChildren();
      const icon = option && optionIcon(option);
      if (icon) { icon.classList.add('cselect__icon'); label.appendChild(icon); }
      label.appendChild(document.createTextNode(option ? option.textContent : ''));
      button.disabled = select.disabled;
      button.setAttribute('aria-label', `${select.getAttribute('aria-label') || select.labels?.[0]?.textContent || 'Select'}: ${label.textContent}`);
      button.setAttribute('aria-invalid', select.getAttribute('aria-invalid') || 'false');
    };
    select.classList.add('cselect__native');
    select.tabIndex = -1;
    select.setAttribute('aria-hidden', 'true');
    select.after(button);
    select.labels?.forEach((l) => l.addEventListener('click', (e) => { e.preventDefault(); button.focus(); }));
    ['change', 'portal:sync'].forEach((type) => select.addEventListener(type, sync));
    new MutationObserver(sync).observe(select, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'aria-invalid'] });
    sync();

    const choose = (option) => {
      if (option.disabled) return;
      nativeValue.set.call(select, option.value);
      sync();
      select.dispatchEvent(new Event('input', { bubbles: true }));
      select.dispatchEvent(new Event('change', { bubbles: true }));
      closeList();
    };
    const open = () => {
      if (openList?.button === button) { closeList(); return; }
      closeList(false);
      const pop = document.createElement('div');
      pop.className = 'menu cselect__pop';
      const list = document.createElement('div');
      list.className = 'cselect__list';
      list.setAttribute('role', 'listbox');
      list.setAttribute('aria-label', select.getAttribute('aria-label') || select.labels?.[0]?.textContent || 'Options');
      const items = Array.from(select.options).map((option) => {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'menu__item cselect__option';
        item.setAttribute('role', 'option');
        item.setAttribute('aria-selected', String(option.selected));
        item.disabled = option.disabled;
        const text = document.createElement('span');
        text.className = 'cselect__text';
        const icon = optionIcon(option);
        if (icon) { icon.classList.add('cselect__icon'); text.appendChild(icon); }
        text.appendChild(document.createTextNode(option.textContent));
        if (option.dataset.hint) text.appendChild(Portal.el('span', { className: 'cselect__hint', text: option.dataset.hint }));
        item.append(text, Portal.icon('check'));
        item.dataset.search = `${option.textContent} ${option.dataset.hint || ''} ${option.value}`.toLowerCase();
        item.addEventListener('click', () => choose(option));
        list.appendChild(item);
        return item;
      });
      let search = null;
      if (select.hasAttribute('data-search') || select.options.length >= SEARCH_FROM) {
        search = Portal.el('input', { className: 'input cselect__search', attrs: { type: 'search', placeholder: 'Search', autocomplete: 'off', 'aria-label': 'Search options' } });
        const none = Portal.el('p', { className: 'cselect__none', text: 'No matches' });
        none.hidden = true;
        search.addEventListener('input', () => {
          const q = search.value.trim().toLowerCase();
          items.forEach((item) => { item.hidden = Boolean(q) && !item.dataset.search.includes(q); });
          none.hidden = items.some((item) => !item.hidden);
        });
        search.addEventListener('keydown', (event) => {
          if (event.key === 'Enter') { event.preventDefault(); list.querySelector('.menu__item:not(:disabled):not([hidden])')?.click(); }
        });
        pop.append(Portal.el('div', { className: 'cselect__search-wrap' }, [Portal.iconEl('search'), search]), list, none);
      } else {
        pop.appendChild(list);
      }
      Portal.showOnTop(pop);
      const box = button.getBoundingClientRect();
      pop.style.minWidth = `${Math.max(box.width, search ? 260 : 0)}px`;
      const below = box.bottom + 4 + pop.offsetHeight <= window.innerHeight;
      // Opening upwards: anchor the bottom edge so the list stays on the field while a search narrows it.
      if (below || box.top - pop.offsetHeight - 4 < 8) pop.style.top = `${Math.max(8, below ? box.bottom + 4 : 8)}px`;
      else { pop.style.top = 'auto'; pop.style.bottom = `${window.innerHeight - box.top + 4}px`; }
      pop.style.left = `${Math.max(8, Math.min(box.left, window.innerWidth - pop.offsetWidth - 8))}px`;
      button.setAttribute('aria-expanded', 'true');
      openList = { list: pop, button, search };
      if (search) search.focus();
      else (list.querySelector('[aria-selected="true"]') || list.querySelector('.menu__item:not(:disabled)'))?.focus();
    };
    button.addEventListener('click', open);
    button.addEventListener('keydown', (event) => {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) { event.preventDefault(); open(); }
    });
  }
  document.addEventListener('keydown', (event) => {
    if (!openList) return;
    const items = Array.from(openList.list.querySelectorAll('.menu__item:not(:disabled):not([hidden])'));
    const index = items.indexOf(document.activeElement);
    const inSearch = document.activeElement === openList.search;
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeList(); }
    else if (event.key === 'ArrowDown') { event.preventDefault(); items[Math.min(items.length - 1, index + 1)]?.focus(); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); if (index <= 0 && openList.search) openList.search.focus(); else items[Math.max(0, index - 1)]?.focus(); }
    else if (event.key === 'Tab') closeList(false);
    else if (inSearch) { /* typing goes to the search box */ }
    else if (openList.search && event.key.length === 1) openList.search.focus();
    else if (event.key.length === 1) items.find((i) => i.textContent.trim().toLowerCase().startsWith(event.key.toLowerCase()))?.focus();
  }, true); // capture: Esc closes the list before a drawer or dialog sees it
  document.addEventListener('click', (event) => {
    if (openList && !openList.list.contains(event.target) && !openList.button.contains(event.target)) closeList(false);
  });
  document.addEventListener('scroll', (event) => { if (openList && !openList.list.contains(event.target)) closeList(false); }, true);
  window.addEventListener('resize', () => closeList(false));

  /*
   * Date field (v3): every <input type="date" class="input"> gets a design-system calendar instead of the
   * browser's. The native input stays (hidden) and keeps the ISO value, min, max, events and errors, so page
   * code is unchanged. Calendar: month title (click for years), prev/next, Mo–Su grid, Clear and Today.
   * Keys: arrows move a day/week, PageUp/PageDown a month, Enter picks, Esc closes.
   */
  const nativeInputValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const parseIso = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || '') ? new Date(`${v}T00:00:00`) : null);
  const longDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const monthTitle = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' });
  const monthShort = new Intl.DateTimeFormat('en-GB', { month: 'short' });
  let openDate = null;
  function closeDate(focusButton = true) {
    if (!openDate) return;
    openDate.pop.remove();
    openDate.button.setAttribute('aria-expanded', 'false');
    if (focusButton) openDate.button.focus();
    openDate = null;
  }
  function enhanceDate(input) {
    if (input.dataset.enhanced || input.hasAttribute('data-native')) return;
    input.dataset.enhanced = 'true';
    const button = Portal.el('button', { className: `${input.className} cdate`, attrs: { type: 'button', 'aria-haspopup': 'dialog', 'aria-expanded': 'false' } });
    const label = Portal.el('span', { className: 'cdate__label' });
    button.append(label, Portal.icon('calendar'));
    const sync = () => {
      const d = parseIso(nativeInputValue.get.call(input));
      label.textContent = d ? longDate.format(d) : (input.getAttribute('placeholder') || 'Select a date');
      label.classList.toggle('is-placeholder', !d);
      button.disabled = input.disabled;
      button.setAttribute('aria-invalid', input.getAttribute('aria-invalid') || 'false');
      button.setAttribute('aria-label', `${input.getAttribute('aria-label') || input.labels?.[0]?.textContent || 'Date'}: ${d ? longDate.format(d) : 'none'}`);
    };
    Object.defineProperty(input, 'value', { configurable: true, get() { return nativeInputValue.get.call(this); }, set(v) { nativeInputValue.set.call(this, v); sync(); } });
    input.classList.add('cselect__native');
    input.tabIndex = -1;
    input.setAttribute('aria-hidden', 'true');
    input.after(button);
    input.labels?.forEach((l) => l.addEventListener('click', (e) => { e.preventDefault(); button.focus(); }));
    input.addEventListener('focus', () => button.focus());
    ['change', 'portal:sync'].forEach((type) => input.addEventListener(type, sync));
    new MutationObserver(sync).observe(input, { attributes: true, attributeFilter: ['disabled', 'aria-invalid', 'value'] });
    sync();

    const pick = (value) => {
      nativeInputValue.set.call(input, value);
      sync();
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      closeDate();
    };
    const allowed = (d) => {
      const v = iso(d);
      return !(input.min && v < input.min) && !(input.max && v > input.max);
    };

    function open() {
      if (openDate?.button === button) { closeDate(); return; }
      closeDate(false);
      closeList(false);
      const selected = parseIso(input.value);
      const today = new Date(Portal.data?.cards?.NOW || Date.now());
      let view = new Date((selected || (input.max && parseIso(input.max) < today ? parseIso(input.max) : today)).getTime());
      view.setDate(1);
      let mode = 'days';
      let focusIso = iso(selected || today);
      const pop = Portal.el('div', { className: 'menu cdate__pop', attrs: { role: 'dialog', 'aria-label': 'Choose a date' } });
      const title = Portal.el('button', { className: 'cdate__title', attrs: { type: 'button', 'aria-live': 'polite' } });
      const prev = Portal.btn('Previous', { iconName: 'chevron-left', iconOnly: true, variant: 'ghost', size: 'sm' });
      const next = Portal.btn('Next', { iconName: 'chevron-right', iconOnly: true, variant: 'ghost', size: 'sm' });
      const body = Portal.el('div', { className: 'cdate__body' });
      const foot = Portal.el('div', { className: 'cdate__foot' }, [
        Portal.btn('Clear', { variant: 'ghost', size: 'sm', onClick: () => pick('') }),
        Portal.btn('Today', { variant: 'ghost', size: 'sm', attrs: { disabled: !allowed(today) }, onClick: () => pick(iso(today)) }),
      ]);
      pop.append(Portal.el('div', { className: 'cdate__head' }, [title, Portal.el('span', { className: 'cdate__nav' }, [prev, next])]), body, foot);

      function render() {
        body.replaceChildren();
        if (mode === 'days') {
          title.textContent = monthTitle.format(view);
          title.append(Portal.icon('chevron-down'));
          body.appendChild(Portal.el('div', { className: 'cdate__week' }, ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => Portal.el('span', { text: d }))));
          const grid = Portal.el('div', { className: 'cdate__grid', attrs: { role: 'grid' } });
          const start = new Date(view.getTime());
          start.setDate(1 - ((view.getDay() + 6) % 7));
          for (let i = 0; i < 42; i++) {
            const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
            const v = iso(d);
            const day = Portal.el('button', { className: 'cdate__day', text: String(d.getDate()), attrs: { type: 'button', 'data-iso': v, tabindex: v === focusIso ? '0' : '-1', 'aria-label': longDate.format(d), 'aria-pressed': String(selected ? v === iso(selected) : false), disabled: !allowed(d) } });
            if (d.getMonth() !== view.getMonth()) day.classList.add('is-outside');
            if (v === iso(today)) day.classList.add('is-today');
            day.addEventListener('click', () => pick(v));
            grid.appendChild(day);
          }
          body.appendChild(grid);
        } else if (mode === 'years') {
          const first = view.getFullYear() - (view.getFullYear() % 12);
          title.textContent = `${first} – ${first + 11}`;
          body.appendChild(Portal.el('div', { className: 'cdate__cells' }, Array.from({ length: 12 }, (_, i) => first + i).map((y) => {
            const cell = Portal.el('button', { className: 'cdate__cell', text: String(y), attrs: { type: 'button', 'aria-pressed': String(y === view.getFullYear()) } });
            cell.addEventListener('click', () => { view.setFullYear(y); mode = 'months'; render(); });
            return cell;
          })));
        } else {
          title.textContent = String(view.getFullYear());
          body.appendChild(Portal.el('div', { className: 'cdate__cells' }, Array.from({ length: 12 }, (_, m) => {
            const cell = Portal.el('button', { className: 'cdate__cell', text: monthShort.format(new Date(2000, m, 1)), attrs: { type: 'button', 'aria-pressed': String(m === view.getMonth()) } });
            cell.addEventListener('click', () => { view.setMonth(m); mode = 'days'; focusIso = iso(view); render(); });
            return cell;
          })));
        }
      }
      const step = (n) => {
        if (mode === 'days') view.setMonth(view.getMonth() + n);
        else if (mode === 'years') view.setFullYear(view.getFullYear() + 12 * n);
        else view.setFullYear(view.getFullYear() + n);
        render();
      };
      prev.addEventListener('click', () => step(-1));
      next.addEventListener('click', () => step(1));
      title.addEventListener('click', () => { mode = mode === 'days' ? 'years' : 'days'; render(); });
      pop.addEventListener('keydown', (event) => {
        const day = event.target.closest('.cdate__day');
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeDate(); return; }
        if (!day) return;
        const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
        const d = parseIso(day.dataset.iso);
        if (moves[event.key]) d.setDate(d.getDate() + moves[event.key]);
        else if (event.key === 'PageUp') d.setMonth(d.getMonth() - 1);
        else if (event.key === 'PageDown') d.setMonth(d.getMonth() + 1);
        else return;
        event.preventDefault();
        focusIso = iso(d);
        if (d.getMonth() !== view.getMonth() || d.getFullYear() !== view.getFullYear()) { view = new Date(d.getFullYear(), d.getMonth(), 1); render(); }
        pop.querySelectorAll('.cdate__day').forEach((b) => b.setAttribute('tabindex', b.dataset.iso === focusIso ? '0' : '-1'));
        pop.querySelector(`[data-iso="${focusIso}"]`)?.focus();
      });
      render();
      Portal.showOnTop(pop);
      const box = button.getBoundingClientRect();
      const below = box.bottom + 4 + pop.offsetHeight <= window.innerHeight;
      pop.style.top = `${Math.max(8, below ? box.bottom + 4 : box.top - pop.offsetHeight - 4)}px`;
      pop.style.left = `${Math.max(8, Math.min(box.left, window.innerWidth - pop.offsetWidth - 8))}px`;
      button.setAttribute('aria-expanded', 'true');
      openDate = { pop, button };
      (pop.querySelector('.cdate__day[tabindex="0"]:not(:disabled)') || pop.querySelector('.cdate__day:not(:disabled)'))?.focus();
    }
    button.addEventListener('click', open);
    button.addEventListener('keydown', (event) => { if (['ArrowDown', 'Enter', ' '].includes(event.key)) { event.preventDefault(); open(); } });
  }
  document.addEventListener('click', (event) => {
    // composedPath: a click on a cell that re-renders (year, month) is no longer inside the pop by now.
    if (openDate && !event.composedPath().includes(openDate.pop) && !openDate.button.contains(event.target)) closeDate(false);
  });
  document.addEventListener('scroll', (event) => { if (openDate && !openDate.pop.contains(event.target)) closeDate(false); }, true);
  window.addEventListener('resize', () => closeDate(false));

  /*
   * Upload field (v3): every <input type="file" class="input"> becomes a drop zone with an icon, "Choose a file
   * or drag it here", the accepted types and, once chosen, the file name, size and Remove. The native input
   * stays inside (visually hidden) so its change event, files and errors work as before.
   */
  function enhanceFile(input) {
    if (input.dataset.enhanced || input.hasAttribute('data-native')) return;
    input.dataset.enhanced = 'true';
    const types = (input.accept || '').split(',').map((t) => t.trim().split('/').pop().replace('jpeg', 'JPEG').replace('png', 'PNG').replace('pdf', 'PDF').replace('webp', 'WebP')).filter(Boolean);
    const zone = Portal.el('label', { className: 'cupload', attrs: { for: input.id || null } });
    const empty = Portal.el('span', { className: 'cupload__empty' }, [
      Portal.el('span', { className: 'cupload__icon' }, [Portal.icon('upload')]),
      Portal.el('span', { className: 'cupload__text' }, [
        Portal.el('span', {}, [Portal.el('span', { className: 'cupload__link', text: 'Choose a file' }), ' or drag it here']),
        Portal.el('span', { className: 'cupload__hint', text: types.length ? `${types.join(', ')} · up to 10 MB` : 'Up to 10 MB' }),
      ]),
    ]);
    const nameEl = Portal.el('span', { className: 'cupload__name' });
    const sizeEl = Portal.el('span', { className: 'cupload__hint' });
    const remove = Portal.btn('Remove', { variant: 'ghost', size: 'sm' });
    const chosen = Portal.el('span', { className: 'cupload__chosen' }, [
      Portal.el('span', { className: 'cupload__icon' }, [Portal.icon('file')]),
      Portal.el('span', { className: 'cupload__text' }, [nameEl, sizeEl]),
      remove,
    ]);
    input.classList.add('cupload__native');
    input.replaceWith(zone);
    zone.append(input, empty, chosen);
    const sync = () => {
      const file = input.files?.[0];
      zone.classList.toggle('has-file', Boolean(file));
      empty.hidden = Boolean(file);
      chosen.hidden = !file;
      if (file) {
        nameEl.textContent = file.name;
        sizeEl.textContent = file.size >= 1048576 ? `${(file.size / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(file.size / 1024))} KB`;
      }
      zone.classList.toggle('is-invalid', input.getAttribute('aria-invalid') === 'true');
    };
    input.addEventListener('change', sync);
    new MutationObserver(sync).observe(input, { attributes: true, attributeFilter: ['aria-invalid'] });
    remove.addEventListener('click', (event) => {
      event.preventDefault();
      input.value = '';
      sync();
      input.dispatchEvent(new Event('change', { bubbles: true }));
      input.focus();
    });
    ['dragenter', 'dragover'].forEach((type) => zone.addEventListener(type, (event) => { event.preventDefault(); zone.classList.add('is-dragging'); }));
    ['dragleave', 'drop'].forEach((type) => zone.addEventListener(type, () => zone.classList.remove('is-dragging')));
    zone.addEventListener('drop', (event) => {
      event.preventDefault();
      if (!event.dataTransfer?.files?.length) return;
      input.files = event.dataTransfer.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    sync();
  }

  const enhanceAll = (scope = document) => {
    scope.querySelectorAll('select.select').forEach(enhanceSelect);
    scope.querySelectorAll('input.input[type="date"]').forEach(enhanceDate);
    scope.querySelectorAll('input.input[type="file"]').forEach(enhanceFile);
  };
  Portal.enhanceSelects = enhanceAll;
  enhanceAll();

  let enhanceQueued = false;
  new MutationObserver(() => {
    if (enhanceQueued) return;
    enhanceQueued = true;
    requestAnimationFrame(() => { enhanceQueued = false; enhanceAll(); }); // enhance selects added later (drawers, filters)
  }).observe(document.body, { childList: true, subtree: true });
})();
