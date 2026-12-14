/*
 * Checkout (round 12, redesigned in v2): the hosted checkout buyers pay on.
 *   v2: one "Look and feel" card with five numbered steps, a browser-framed preview and a
 *   collapsed developer section.
 *   - On-ramp card: feature flags set by the platform team + on-ramp sessions table.
 *   - Form: theme, corners, brand (display name, accent, logo), card payment page (crossmintPage), links.
 *   - Live preview repaints on every change; the save bar (Reset / Save design) appears when dirty.
 *   - "Open a checkout from your server": POST /widget/sessions sample.
 * Save = PUT /dashboard/widget/branding (send only what changed; null resets). New checkouts use it; open
 * checkouts keep their look. Flags and limits: GET /dashboard/widget/features. Sessions: GET /dashboard/widget/onramp-sessions
 * (status CREATED, PENDING, PAID, FAILED, REJECTED, CANCELLED, ERROR, EXPIRED, REFUNDED, PARTIALLY_REFUNDED).
 */
(function () {
  'use strict';

  const Portal = window.Portal;
  const { el, iconEl, fmt } = Portal;
  const C = Portal.data.checkout;
  const $ = (s, scope = document) => scope.querySelector(s);
  const form = $('[data-design-form]');
  const MAX_LOGO_BYTES = 24 * 1024;
  const HEX = /^#[0-9a-f]{6}$/i;
  let logoData = ''; // data: URL of an uploaded logo (prototype only)

  /* On-ramp ---------------------------------------------------------------------------- */
  function flag(label, on) {
    return el('span', { className: `badge${on ? ' badge--success' : ''}`, text: `${label} · ${on ? 'On' : 'Off'}` });
  }

  Portal.lazy.register('onramp', {
    fetch: () => Portal.request(C.onrampSessions),
    render: (rows) => {
      const f = C.features;
      $('[data-onramp-flags]').replaceChildren(flag('Buy crypto by card', f.onramp), flag('Buy first, then pay', f.buyThenPay), flag('Always buy first', f.skipQuestion), flag('Pay by card to you', f.payByCard));
      const limit = (v, none) => (v === null ? none : `${fmt.money(v)} USD`);
      $('[data-onramp-limits]').textContent = `Such an order stays open ${f.orderWindowHours} hours, and a card purchase is waited for up to ${f.purchaseWaitHours} hours. Limits: ${limit(f.limits.min, 'no minimum')}, ${limit(f.limits.max, 'no maximum')}. Your checkout page also receives stage messages (OFFER, CHOOSE, BUY_FORM, BUY_WAIT, FUNDED, SENDING, PAID, CARD_FORM, CARD_WAIT): hints for help text only, never proof of payment.`;
      const table = Portal.dataTable($('[data-onramp-table]'), {
        pageSize: 8,
        rowLabel: (r) => `on-ramp session ${r.reference}`,
        empty: { icon: 'wallet', title: 'No on-ramp sessions yet', text: 'Sessions you start with POST /widget/onramp-sessions show here.' },
        columns: [
          { label: 'Created', filter: { type: 'date', value: (r) => r.created }, render: (r) => el('span', { className: 'u-muted', text: fmt.dateTime(r.created) }) },
          { label: 'Reference', filter: { type: 'text', value: (r) => r.reference }, render: (r) => Portal.copyable(r.reference, { label: 'Copy reference' }) },
          { label: 'Amount', num: true, filter: { type: 'number', value: (r) => (r.amount ? Number(r.amount) : '') }, render: (r) => (r.amount ? el('span', { className: 'u-num', text: `${fmt.money(r.amount)} ${r.currency}` }) : el('span', { className: 'u-muted', text: '—' })) },
          { label: 'Wallet', render: (r) => (r.wallet ? el('span', { className: 'u-mono', text: r.wallet }) : el('span', { className: 'u-muted', text: '—' })) },
          { label: 'Status', filter: { type: 'options', value: (r) => r.status, label: fmt.humanize }, render: (r) => Portal.badge(r.status) },
        ],
      });
      table.setRows(rows);
    },
  });

  /* Form controls ---------------------------------------------------------------------- */
  function themeOption(t) {
    const swatch = el('span', { className: 'cd-theme__swatch', attrs: { 'aria-hidden': 'true' } });
    swatch.style.setProperty('--from', t.from);
    swatch.style.setProperty('--to', t.to);
    // A tiny checkout drawn inside each swatch: a header line, two method rows and a pay button
    swatch.append(el('span', { className: 'cd-theme__mini' }, [el('i'), el('i'), el('i'), el('b')]), el('span', { className: 'cd-theme__check' }, [iconEl('check')]));
    return el('label', { className: 'cd-theme' }, [
      el('input', { attrs: { type: 'radio', name: 'theme', value: t.id, checked: t.id === C.design.theme } }),
      swatch,
      el('span', { className: 'cd-theme__label', text: t.label }),
    ]);
  }

  function radioCard(name, value, title, desc, checked) {
    return el('label', { className: 'radio-card' }, [
      el('input', { attrs: { type: 'radio', name, value, checked } }),
      el('span', { className: 'radio-card__body' }, [
        el('span', { className: 'radio-card__title', text: title }),
        el('span', { className: 'radio-card__desc', text: desc }),
      ]),
      el('span', { className: 'radio-card__dot', attrs: { 'aria-hidden': 'true' } }),
    ]);
  }

  $('[data-themes]').replaceChildren(...C.THEMES.map(themeOption));
  // Corners: each option shows a field and a Pay button drawn with that radius
  $('[data-corners]').replaceChildren(...C.CORNERS.map((c) => el('label', { className: 'cd-corner' }, [
    el('input', { attrs: { type: 'radio', name: 'corners', value: c.id, checked: c.id === C.design.corners } }),
    el('span', { className: 'cd-corner__text' }, [el('b', { text: c.label }), el('span', { className: 't-meta', text: c.desc })]),
    el('span', { className: `cd-corner__demo cd-corner__demo--${c.id.toLowerCase()}`, attrs: { 'aria-hidden': 'true' } }, [el('span', { className: 'cd-corner__field' }), el('span', { className: 'cd-corner__btn', text: 'Pay' })]),
  ])));
  $('[data-card-pages]').replaceChildren(...C.CARD_PAGES.map((p) => radioCard('crossmintPage', p.id, p.label, p.desc, p.id === (C.design.crossmintPage || ''))));
  $('[data-card-page-note]').hidden = C.crossmintPageConfigured !== false;

  const accent = $('#cd-accent');
  const picker = $('#cd-accent-picker');
  $('[data-swatches]').replaceChildren(...C.ACCENTS.map((hex) => {
    const b = el('button', { className: 'cd-swatch', attrs: { type: 'button', 'aria-label': `Use ${hex}`, 'aria-pressed': 'false', 'data-hex': hex } });
    b.style.setProperty('--swatch', hex);
    b.addEventListener('click', () => { accent.value = hex; accent.dispatchEvent(new Event('input', { bubbles: true })); });
    return b;
  }));
  picker.addEventListener('input', () => { accent.value = picker.value; accent.dispatchEvent(new Event('input', { bubbles: true })); });

  /* Logo */
  const logoMode = $('#cd-logo');
  const logoFile = $('[data-logo-file]');
  const logoUrl = $('[data-logo-url]');
  logoFile.addEventListener('change', () => {
    const file = logoFile.files[0];
    if (!file) return;
    const okType = ['image/png', 'image/jpeg', 'image/webp'].includes(file.type);
    if (!okType || file.size > MAX_LOGO_BYTES) {
      Portal.fieldError(logoMode, okType ? `This file is ${Math.ceil(file.size / 1024)} KB. Use one of 24 KB or less.` : 'Use a PNG, JPEG or WebP image.');
      logoFile.value = '';
      return;
    }
    Portal.fieldError(logoMode, '');
    const reader = new FileReader();
    reader.addEventListener('load', () => { logoData = String(reader.result); $('[data-logo-name]').textContent = file.name; paint(); });
    reader.readAsDataURL(file);
  });

  /* Values ----------------------------------------------------------------------------- */
  function values() {
    const data = new FormData(form);
    return {
      theme: data.get('theme'), corners: data.get('corners'), crossmintPage: data.get('crossmintPage') || null,
      displayName: String(data.get('displayName') || '').trim(),
      accent: String(data.get('accent') || '').trim(),
      logoKind: data.get('logoKind') || null, logoUrl: String(data.get('logoValue') || '').trim(),
      supportUrl: String(data.get('supportUrl') || '').trim(), termsUrl: String(data.get('termsUrl') || '').trim(),
    };
  }
  const accentOf = (v) => (HEX.test(v.accent) ? v.accent.toLowerCase() : C.DEFAULT_ACCENT);

  /* Preview ---------------------------------------------------------------------------- */
  const preview = $('[data-preview]');
  function method(title, desc, badge) {
    return el('div', { className: 'ckp__method' }, [
      el('span', { className: 'ckp__dot', attrs: { 'aria-hidden': 'true' } }),
      el('span', { className: 'ckp__method-text' }, [
        el('span', { className: 'ckp__method-title' }, [title, badge ? el('span', { className: 'ckp__pill', text: badge }) : null]),
        el('span', { className: 'ckp__method-desc', text: desc }),
      ]),
      iconEl('chevron-right'),
    ]);
  }

  function paint() {
    const v = values();
    const theme = C.THEMES.find((t) => t.id === v.theme) || C.THEMES[0];
    const corners = C.CORNERS.find((c) => c.id === v.corners) || C.CORNERS[0];
    const hex = accentOf(v);
    preview.style.setProperty('--ckp-from', theme.from);
    preview.style.setProperty('--ckp-to', theme.to);
    preview.style.setProperty('--ckp-accent', hex);
    preview.style.setProperty('--ckp-radius', `${corners.radius}px`);
    const name = v.displayName || 'Payment';
    // A linked logo is fetched by the buyer's checkout, not by Portal (CSP), so the sketch shows the initial.
    const logoSrc = v.logoKind === 'DATA' ? logoData : '';
    const mark = logoSrc ? el('img', { className: 'ckp__logo', attrs: { src: logoSrc, alt: '' } }) : el('span', { className: 'ckp__mark', text: name.charAt(0).toUpperCase() });
    preview.setAttribute('aria-label', `Checkout preview: ${theme.label} theme, ${corners.label.toLowerCase()} corners, accent ${hex}, named ${name}`);
    preview.replaceChildren(
      el('div', { className: 'ckp__head' }, [el('span', { className: 'ckp__brand' }, [mark, el('span', { text: name })]), el('span', { className: 'ckp__ref', text: 'invoice-1001' })]),
      el('p', { className: 'ckp__label', text: 'Amount due' }),
      el('p', { className: 'ckp__amount' }, [el('span', { className: 'ckp__int', text: '25' }), el('span', { className: 'ckp__dec', text: '.00' }), el('span', { className: 'ckp__cur', text: 'USD' })]),
      el('div', { className: 'ckp__methods' }, [
        method('Pay with crypto', 'Choose your coin on the secure payment page', 'Recommended'),
        method('Card, then USDC', 'Buy USDC by card, then pay'),
        method('Pay by card', 'Card payment on the secure payment page'),
      ]),
      el('div', { className: 'ckp__foot' }, [el('span', {}, [iconEl('lock'), 'Secure payment']), el('span', { className: 'ckp__pay', text: 'Pay' })]),
      el('p', { className: 'ckp__links', text: 'Support · Terms' }),
    );
    document.querySelectorAll('.cd-swatch').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.hex === hex)));
    if (HEX.test(v.accent)) picker.value = v.accent.toLowerCase();
    $('[data-logo-upload]').hidden = v.logoKind !== 'DATA';
    logoUrl.hidden = v.logoKind !== 'LINK';
    const unsaved = dirty && dirty.isDirty();
    const state = $('[data-preview-state]');
    state.textContent = unsaved ? 'Not saved yet' : 'Saved design';
    state.className = `badge ${unsaved ? 'badge--warning' : 'badge--plain'}`;
    const swatch = el('span', { className: 'cd-applied__dot', attrs: { 'aria-hidden': 'true' } });
    swatch.style.setProperty('--swatch', hex);
    const page = C.CARD_PAGES.find((x) => x.id === (v.crossmintPage || ''));
    $('[data-applied]').replaceChildren(...[theme.label, `${corners.label} corners`, [swatch, hex], page ? page.label : null].filter(Boolean)
      .map((t) => el('span', { className: 'chip' }, Array.isArray(t) ? t : [t])));
  }

  /* Validation + save ------------------------------------------------------------------ */
  function httpsOrEmpty(input, label) {
    const value = input.value.trim();
    const ok = !value || /^https:\/\/[^\s/$.?#].[^\s]*$/i.test(value);
    return Portal.fieldError(input, ok ? '' : `${label} must start with https://`);
  }

  function validate() {
    const v = values();
    const checks = [
      Portal.fieldError(accent, !v.accent || HEX.test(v.accent) ? '' : 'Use a colour like #2f6bff.'),
      httpsOrEmpty($('#cd-support'), 'The support link'),
      httpsOrEmpty($('#cd-terms'), 'The terms link'),
      v.logoKind === 'LINK' ? httpsOrEmpty(logoUrl, 'The logo link') && Portal.fieldError(logoUrl, v.logoUrl ? '' : 'Paste an https link to your logo.') : true,
      v.logoKind === 'DATA' ? Portal.fieldError(logoMode, logoData ? '' : 'Choose an image to upload, or pick No logo.') : Portal.fieldError(logoMode, ''),
    ];
    const firstBad = form.querySelector('[aria-invalid="true"]');
    if (firstBad) firstBad.focus();
    return checks.every(Boolean);
  }

  const dirty = Portal.trackDirty(form, $('[data-save-bar]'), { onSave: () => validate() });
  form.addEventListener('input', paint);
  form.addEventListener('change', paint);
  $('[data-discard]').addEventListener('click', () => window.setTimeout(paint));
  $('[data-save]').addEventListener('click', () => window.setTimeout(paint, 700));

  /* Server sample ---------------------------------------------------------------------- */
  $('[data-widget-sample]').replaceChildren(Portal.codePanel('POST /widget/sessions', { reference: 'invoice-1001', amount: '25.00', currency: 'USD' }));

  paint();
})();
