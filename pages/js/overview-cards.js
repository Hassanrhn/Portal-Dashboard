/*
 * Overview → Cardholder cards panel (beside the volume chart).
 *
 * One card per cardholder, so support can reach a number, freeze a card or check a card without leaving Overview.
 *   - Search (combobox): name, email or last 4 digits. ↑ ↓ move, Enter selects, Esc closes. "/" focuses it.
 *   - ← → (or the arrow buttons) switch cardholder while focus is in the panel but not in the search field.
 *   - On the card: Copy (full number) and Freeze / Unfreeze top-right, the eye on the number row shows the full number.
 *   - Click the card (or Enter / Space on it) to flip: number, expiry and CVV with copy. Both reveals hide after 60 s
 *     with a visible countdown, and are offered only while the card is ACTIVE or ON_HOLD (frozen).
 *   - Freeze asks for a reason; the issuer answers SUBMITTED first ("Freeze requested") and the card freezes once applied.
 *
 * Data: Portal.data.cards (pages/js/data/cards.js). Replace with GET /cards/cardholders and GET /cards. Full number,
 * expiry and CVV come from GET /cards/{id}/sensitive (throttled and audited; sample values here) and are never stored.
 */
(function () {
  'use strict';

  const Portal = window.Portal;
  const host = document.querySelector('[data-lazy="holders"]');
  if (!host || !Portal.data?.cards) return;
  const { el, iconEl, badge, avatar } = Portal;
  const { networkOf, cardholders, cards, sensitiveOf, canReveal, cardBadge, requestCardStatus, CARD_STATUS_LABEL, REVEAL_SECONDS } = Portal.data.cards;

  const MAX_RESULTS = 5;
  const byId = new Map(cardholders.map((h) => [h.id, h]));
  const request = (value) => new Promise((resolve) => window.setTimeout(() => resolve(value), 300 + Math.random() * 400));

  const details = sensitiveOf;

  /** Cardholders with at least one card, newest first (the order of the Cardholders table). */
  function buildList() {
    const seen = new Set();
    const list = [];
    cards.forEach((card) => {
      if (seen.has(card.cardholderId) || !byId.has(card.cardholderId)) return;
      seen.add(card.cardholderId);
      list.push({ card, holder: byId.get(card.cardholderId) });
    });
    const order = new Map(cardholders.map((h, i) => [h.id, i]));
    return list.sort((a, b) => order.get(a.holder.id) - order.get(b.holder.id));
  }

  const kbd = (text) => el('span', { className: 'kbd', text });
  const photo = (who, size = 'md') => avatar({ src: `assets/avatars/${who.id}.svg`, name: who.name, size });
  const wordmark = () => el('span', { className: 'logo' }, [el('span', { className: 'logo__word' }, [
    el('span', { className: 'logo__bold', text: 'DIGITAL ASSETS' }), el('span', { className: 'logo__light', text: 'CENTER' }),
  ])]);
  const masked = (card) => `••••  ••••  ••••  ${card.last4}`;
  const typeLabel = (card) => (card.type === 'physical' ? 'Physical' : 'Virtual');
  const fmtTime = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  function render(list) {
    const body = host.querySelector('[data-holders]');
    body.replaceChildren();
    if (!list.length) {
      body.append(el('p', { className: 'hc-none', text: 'No cardholder has a card yet. Cards appear here once an order is active.' }));
      return;
    }

    const state = { index: 0, revealed: false, flipped: false, query: '', active: 0, matches: [] };
    let revealTimer = 0;
    let backTimer = 0;
    const live = el('p', { className: 'u-sr-only', attrs: { 'aria-live': 'polite' } });
    const announce = (text) => { live.textContent = ''; window.setTimeout(() => { live.textContent = text; }, 30); };
    const current = () => list[state.index];

    /* Search ----------------------------------------------------------------------- */
    const listboxId = 'hc-results';
    const input = el('input', {
      className: 'input', attrs: {
        type: 'text', enterkeyhint: 'search', placeholder: 'Search name, email or last 4 digits', autocomplete: 'off', spellcheck: 'false',
        role: 'combobox', 'aria-expanded': 'false', 'aria-controls': listboxId, 'aria-autocomplete': 'list',
        'aria-label': 'Search cardholders by name, email or last 4 digits',
      },
    });
    const slash = kbd('/');
    const results = el('div', { className: 'hc-results', attrs: { id: listboxId, role: 'listbox', 'aria-label': 'Cardholders', hidden: '' } });
    const search = el('div', { className: 'hc-search' }, [
      el('div', { className: 'input-group' }, [iconEl('search', 'input-group__icon'), input, slash]), results,
    ]);

    function highlight(text, q) {
      const i = text.toLowerCase().indexOf(q);
      return i < 0 ? [text] : [text.slice(0, i), el('mark', { text: text.slice(i, i + q.length) }), text.slice(i + q.length)];
    }

    function renderResults() {
      const q = state.query.trim().toLowerCase();
      results.replaceChildren();
      if (!q) { state.matches = []; closeResults(); return; }
      state.matches = list.map((x, i) => ({ ...x, i })).filter(({ holder, card }) =>
        holder.name.toLowerCase().includes(q) || holder.email.includes(q) || card.last4.includes(q)).slice(0, MAX_RESULTS);
      state.active = Math.min(state.active, Math.max(0, state.matches.length - 1));
      if (!state.matches.length) {
        results.append(el('div', { className: 'hc-empty', attrs: { role: 'option', 'aria-disabled': 'true' } }, [
          iconEl('search'), el('b', { text: `No cardholder matches “${state.query.trim()}”` }),
          el('span', { text: 'Try a name, an email or the last 4 digits of a card.' }),
        ]));
        input.removeAttribute('aria-activedescendant');
      } else {
        state.matches.forEach(({ holder, card, i }, n) => {
          const emailHit = !holder.name.toLowerCase().includes(q) && holder.email.includes(q);
          const subText = emailHit ? highlight(holder.email, q) : ['•••• ', ...highlight(card.last4, q), ` · ${typeLabel(card)}`];
          const opt = el('div', { className: 'hc-opt', attrs: { id: `hc-opt-${n}`, role: 'option', 'aria-selected': String(n === state.active) } }, [
            photo(holder, 'sm'),
            el('div', { className: 'hc-who' }, [el('b', {}, highlight(holder.name, q)), el('span', {}, subText)]),
            cardBadge(card),
          ]);
          opt.addEventListener('mousedown', (e) => e.preventDefault()); // keep focus in the field
          opt.addEventListener('click', () => choose(i));
          opt.addEventListener('mousemove', () => { if (state.active !== n) { state.active = n; paintActive(); } });
          results.append(opt);
        });
        results.append(el('div', { className: 'hc-results__foot', attrs: { 'aria-hidden': 'true' } }, [
          el('span', {}, [kbd('↑'), kbd('↓'), 'to move']), el('span', {}, [kbd('Enter'), 'to select']), el('span', {}, [kbd('Esc'), 'to close']),
        ]));
        paintActive();
      }
      results.hidden = false;
      input.setAttribute('aria-expanded', 'true');
    }

    function paintActive() {
      results.querySelectorAll('.hc-opt').forEach((opt, n) => opt.setAttribute('aria-selected', String(n === state.active)));
      input.setAttribute('aria-activedescendant', `hc-opt-${state.active}`);
    }

    function closeResults() {
      results.hidden = true;
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
    }

    function choose(i) {
      input.value = '';
      state.query = '';
      slash.hidden = false;
      closeResults();
      go(i);
      pcard.focus();
    }

    let blurTimer = 0;
    input.addEventListener('input', () => { window.clearTimeout(blurTimer); state.query = input.value; state.active = 0; slash.hidden = !!input.value; renderResults(); });
    input.addEventListener('focus', () => { window.clearTimeout(blurTimer); if (state.query.trim()) renderResults(); });
    // Close a moment after blur so a click on an option still lands; focus or typing cancels it.
    input.addEventListener('blur', () => { blurTimer = window.setTimeout(closeResults, 120); });
    input.addEventListener('keydown', (e) => {
      const n = results.hidden ? 0 : state.matches.length;
      if (e.key === 'ArrowDown' && n) { e.preventDefault(); state.active = (state.active + 1) % n; paintActive(); }
      else if (e.key === 'ArrowUp' && n) { e.preventDefault(); state.active = (state.active - 1 + n) % n; paintActive(); }
      else if (e.key === 'Enter' && n) { e.preventDefault(); choose(state.matches[state.active].i); }
      else if (e.key === 'Escape') {
        e.preventDefault();
        if (!results.hidden) closeResults();
        else { input.value = ''; state.query = ''; slash.hidden = false; }
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target.closest('input, textarea, select, [contenteditable="true"], dialog')) return;
      e.preventDefault();
      input.focus();
    });

    /* Selected cardholder + previous / next ----------------------------------------------- */
    const arrow = (dir) => el('button', {
      className: 'btn btn--secondary btn--sm btn--icon',
      attrs: { type: 'button', 'aria-label': dir === 'left' ? 'Previous cardholder' : 'Next cardholder', 'aria-keyshortcuts': dir === 'left' ? 'ArrowLeft' : 'ArrowRight' },
    }, [iconEl(`chevron-${dir}`)]);
    const prev = arrow('left');
    const next = arrow('right');
    prev.addEventListener('click', () => go(state.index - 1));
    next.addEventListener('click', () => go(state.index + 1));
    const whoRow = el('div', { className: 'hc-who-row' });
    const count = el('span', { className: 'hc-count' });

    /* The card ---------------------------------------------------------------------------- */
    const tool = (label) => {
      const tip = el('span', { className: 'pc__tip', attrs: { 'aria-hidden': 'true' } });
      const button = el('button', { className: 'pc__tool', attrs: { type: 'button', 'aria-label': label } }, [tip]);
      return { button, tip };
    };
    const copyTool = tool('Copy card number');
    const freezeTool = tool('Freeze card');
    const eyeTip = el('span', { className: 'pc__tip', attrs: { 'aria-hidden': 'true' } });
    const eye = el('button', { className: 'pc__eye', attrs: { type: 'button' } }, [eyeTip]);
    const num = el('p', { className: 'pc__num' });
    const meta = el('div', { className: 'pc__meta' });
    const net = el('span', { className: 'pc__netwrap' });
    const rows = el('div', { className: 'pc__details' });
    const timer = el('span', { className: 'pc__timer', attrs: { 'aria-hidden': 'true' } });
    const frontTimer = el('span', { className: 'pc__timer pc__timer--front', attrs: { 'aria-live': 'off', hidden: true } });
    const frostText = el('span', { text: 'Frozen' });

    const setIcon = (button, name) => {
      button.querySelector('svg')?.remove();
      button.prepend(iconEl(name));
    };

    const pcard = el('div', { className: 'pc', attrs: { role: 'button', tabindex: '0', 'aria-roledescription': 'card', 'aria-keyshortcuts': 'ArrowLeft ArrowRight' } }, [
      el('div', { className: 'pc__inner' }, [
        el('div', { className: 'pc__face pc__front' }, [
          el('div', { className: 'pc__top' }, [wordmark()]),
          el('div', { className: 'pc__mid' }, [el('span', { className: 'pc__chip' }), el('div', { className: 'pc__numrow' }, [num, frontTimer, eye])]),
          el('div', { className: 'pc__bottom' }, [meta, net]),
          el('div', { className: 'pc__tools' }, [copyTool.button, freezeTool.button]),
          el('div', { className: 'pc__frost', attrs: { 'aria-hidden': 'true' } }, [iconEl('snowflake'), frostText]),
        ]),
        el('div', { className: 'pc__face pc__back', attrs: { 'aria-hidden': 'true' } }, [
          el('div', { className: 'pc__stripe' }), rows,
          el('span', { className: 'pc__back-note' }, [iconEl('rotate'), 'Click to flip back']), timer,
        ]),
      ]),
    ]);

    function paintCard() {
      const { card, holder } = current();
      const frozen = card.status !== 'active';
      const revealable = canReveal(card);
      const secure = details(card);
      pcard.classList.toggle('is-frozen', frozen);
      frostText.textContent = card.pending ? (card.pending === 'on_hold' ? 'Freeze requested' : 'Unfreeze requested') : CARD_STATUS_LABEL[card.status];
      pcard.classList.toggle('is-flipped', state.flipped);
      pcard.setAttribute('aria-label', `${holder.name}'s ${card.type} card ending ${card.last4}${frozen ? `, ${CARD_STATUS_LABEL[card.status].toLowerCase()}` : ''}. Press Enter to ${state.flipped ? 'flip back' : 'see the card details'}.`);
      pcard.querySelector('.pc__back').setAttribute('aria-hidden', String(!state.flipped));
      pcard.querySelector('.pc__front').toggleAttribute('inert', state.flipped);
      pcard.querySelector('.pc__back').toggleAttribute('inert', !state.flipped);
      num.textContent = state.revealed ? secure.pan.replace(/ /g, '  ') : masked(card);
      eye.disabled = !revealable;
      copyTool.button.disabled = !revealable;
      freezeTool.button.disabled = !revealable || !!card.pending;
      frontTimer.hidden = !state.revealed;
      eye.setAttribute('aria-pressed', String(state.revealed));
      eye.setAttribute('aria-label', state.revealed ? 'Hide card number' : 'Show card number');
      eyeTip.textContent = state.revealed ? 'Hide number' : 'Show number';
      setIcon(eye, state.revealed ? 'eye-off' : 'eye');
      if (!copyTool.button.classList.contains('is-done')) { setIcon(copyTool.button, 'copy'); copyTool.tip.textContent = 'Copy number'; }
      setIcon(freezeTool.button, 'snowflake');
      const onHold = card.status === 'on_hold';
      freezeTool.button.setAttribute('aria-pressed', String(onHold));
      freezeTool.button.setAttribute('aria-label', onHold ? 'Unfreeze card' : 'Freeze card');
      freezeTool.tip.textContent = card.pending ? 'Waiting for the issuer' : onHold ? 'Unfreeze' : 'Freeze';
      freezeTool.button.classList.toggle('is-tip', onHold);
      meta.replaceChildren(el('b', { text: holder.name }), el('span', { text: `${typeLabel(card)} · ${card.currency} · ${card.issuer}` }));
      net.replaceChildren(iconEl(networkOf(card.issuer), 'pc__net'));
      const row = (label, value, toast) => el('div', { className: 'pc__row' }, [
        el('span', { text: label }), el('b', { text: state.flipped ? value : '••••' }),
        el('button', { className: 'pc__copy', attrs: { type: 'button', 'aria-label': `Copy ${label.toLowerCase()}`, 'data-copy': value.replace(/ /g, ''), 'data-copy-toast': toast } }, [iconEl('copy')]),
      ]);
      rows.replaceChildren(row('Card number', secure.pan, 'Card number copied'), row('Expires', secure.expiry, 'Expiry copied'), row('CVV', secure.cvv, 'CVV copied'));
    }

    function paintWho() {
      const { holder } = current();
      whoRow.replaceChildren(
        photo(holder),
        el('div', { className: 'hc-who' }, [el('b', { text: holder.name }), el('span', { text: holder.email })]),
        count, el('div', { className: 'hc-arrows' }, [prev, next]),
      );
      count.textContent = `${state.index + 1} of ${list.length}`;
    }

    function stopTimers() {
      window.clearInterval(revealTimer);
      window.clearInterval(backTimer);
    }

    function go(i) {
      stopTimers();
      state.index = (i + list.length) % list.length;
      state.revealed = false;
      state.flipped = false;
      copyTool.button.classList.remove('is-done', 'is-tip');
      paintWho();
      paintCard();
      const { holder, card } = current();
      announce(`${holder.name}, card ending ${card.last4}, ${state.index + 1} of ${list.length}`);
    }

    function flip(toBack = !state.flipped) {
      if (toBack && !canReveal(current().card)) return;
      stopTimers();
      state.flipped = toBack;
      state.revealed = false;
      paintCard();
      if (!toBack) return;
      let left = REVEAL_SECONDS;
      timer.textContent = `Hides in ${fmtTime(left)}`;
      backTimer = window.setInterval(() => {
        left -= 1;
        timer.textContent = `Hides in ${fmtTime(left)}`;
        if (left <= 0) flip(false);
      }, 1000);
    }

    // Buttons on the card handle their own clicks; a detached target (an icon a button just swapped) is a button click too.
    pcard.addEventListener('click', (e) => { if (!e.target.closest('button') && pcard.contains(e.target)) flip(); });
    pcard.addEventListener('keydown', (e) => {
      if (e.target !== pcard) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); }
    });

    eye.addEventListener('click', () => {
      window.clearTimeout(revealTimer);
      window.clearInterval(revealTimer);
      state.revealed = !state.revealed;
      paintCard();
      if (!state.revealed) return;
      let left = REVEAL_SECONDS;
      frontTimer.textContent = `Hides in ${fmtTime(left)}`;
      revealTimer = window.setInterval(() => {
        left -= 1;
        frontTimer.textContent = `Hides in ${fmtTime(left)}`;
        if (left <= 0) { window.clearInterval(revealTimer); state.revealed = false; paintCard(); }
      }, 1000);
    });

    copyTool.button.addEventListener('click', async () => {
      if (!(await Portal.copyText(details(current().card).pan.replace(/ /g, '')))) {
        Portal.toast('Copy is blocked in this browser. Flip the card and select the number instead.', { icon: 'alert' });
        return;
      }
      const b = copyTool.button;
      b.classList.add('is-done', 'is-tip');
      setIcon(b, 'check');
      copyTool.tip.textContent = 'Number copied';
      announce('Card number copied');
      window.setTimeout(() => { b.classList.remove('is-done', 'is-tip'); paintCard(); }, 1600);
    });

    freezeTool.button.addEventListener('click', () => {
      const { card, holder } = current();
      // PUT /cards/{id}/status: a reason is required to freeze; the issuer answers SUBMITTED, then applies it.
      requestCardStatus(card, holder, () => { if (current().card === card) paintCard(); });
    });

    /* ← → anywhere in the panel except the search field */
    host.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      if (e.target.closest('input, .hc-results') || e.altKey || e.metaKey || e.ctrlKey) return;
      e.preventDefault();
      go(state.index + (e.key === 'ArrowRight' ? 1 : -1));
    });

    const hint = el('p', { className: 'hc-hint' }, [
      el('span', {}, [iconEl('rotate'), 'Click the card to flip']),
      el('span', {}, [kbd('←'), kbd('→'), 'switch cardholder']),
    ]);

    body.append(search, whoRow, pcard, hint, live);
    go(0);
    live.textContent = '';
  }

  Portal.lazy.register('holders', { fetch: () => request(buildList()), render });
})();
