/*
 * Settings → Security → One-time passcodes (OTP).
 *  - Authenticator app: generates a TOTP secret (RFC 6238, HMAC-SHA1, 30 s, 6 digits), shows the key and
 *    otpauth URI, previews the live code, and verifies a code typed by the user before turning it on.
 *  - Backup codes: ten single-use codes, shown once, copy or download.
 *  - Support verification code: a 6-digit code valid for 5 minutes.
 * Secrets come from crypto.getRandomValues and never leave the page. In production the server generates
 * and stores the secret (see docs/API.md); this prototype only demonstrates the flow.
 */
(function () {
  'use strict';

  const Portal = window.Portal;
  const { el, btn, iconEl } = Portal;
  const $ = (s) => document.querySelector(s);
  const ACCOUNT = 'pocket@pocket.com';
  const ISSUER = 'The Orange Card';
  const STEP = 30;
  const SUPPORT_TTL = 300;
  const state = { enabled: false, secret: null, hasBackup: false };

  /* TOTP ------------------------------------------------------------------------------ */
  const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  function base32(bytes) {
    let bits = '';
    bytes.forEach((b) => { bits += b.toString(2).padStart(8, '0'); });
    return bits.match(/.{1,5}/g).map((chunk) => B32[parseInt(chunk.padEnd(5, '0'), 2)]).join('');
  }
  async function totp(secret, counter) {
    const key = await crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
    const msg = new ArrayBuffer(8);
    new DataView(msg).setUint32(4, counter);
    const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, msg));
    const offset = mac[mac.length - 1] & 0x0f;
    const bin = ((mac[offset] & 0x7f) << 24) | (mac[offset + 1] << 16) | (mac[offset + 2] << 8) | mac[offset + 3];
    return String(bin % 1000000).padStart(6, '0');
  }
  const counterNow = () => Math.floor(Date.now() / 1000 / STEP);
  const secondsLeft = () => STEP - (Math.floor(Date.now() / 1000) % STEP);
  const spaced = (code) => `${code.slice(0, 3)} ${code.slice(3)}`;

  function syncStatus() {
    const badge = $('[data-otp-status]');
    badge.className = `badge${state.enabled ? ' badge--success' : ''}`;
    badge.textContent = state.enabled ? 'Authenticator on' : 'Not set up';
    $('[data-otp-setup]').replaceChildren(iconEl('shield'), state.enabled ? 'Reset' : 'Set up');
  }

  /** Live code with a countdown bar; returns a stop() function. */
  function liveCode(secret, host) {
    const code = el('span', { className: 'otp-live__code u-num' });
    const bar = el('span', { className: 'otp-live__bar' });
    const left = el('span', { className: 'otp-live__left t-meta' });
    host.replaceChildren(el('div', { className: 'otp-live' }, [code, el('span', { className: 'otp-live__track' }, [bar]), left]));
    let last = -1;
    const tick = async () => {
      const counter = counterNow();
      if (counter !== last) { last = counter; code.textContent = spaced(await totp(secret, counter)); Portal.animateSwap(code); }
      const s = secondsLeft();
      bar.style.setProperty('--left', String(s / STEP));
      left.textContent = `New code in ${s}s`;
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }

  /* Authenticator setup ------------------------------------------------------------------ */
  function openSetup() {
    const secret = crypto.getRandomValues(new Uint8Array(20));
    const key = base32(secret);
    const uri = `otpauth://totp/${encodeURIComponent(`${ISSUER}:${ACCOUNT}`)}?secret=${key}&issuer=${encodeURIComponent(ISSUER)}&algorithm=SHA1&digits=6&period=${STEP}`;
    const live = el('div');
    const input = el('input', { className: 'input input--mono u-num', attrs: { id: 'otp-verify', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '7', placeholder: '123 456' } });
    let stop = () => {};
    const drawer = Portal.drawer.open({
      title: state.enabled ? 'Reset authenticator app' : 'Set up authenticator app',
      subtitle: `For ${ACCOUNT}`,
      modal: true,
      onClose: () => stop(),
      body: [
        el('ol', { className: 'otp-steps' }, [
          el('li', {}, [el('b', { text: 'Add the key to your app. ' }), 'Choose “Enter a setup key”, or open the link on your phone.']),
          el('li', {}, [el('b', { text: 'Type the 6-digit code ' }), 'your app shows to confirm.']),
        ]),
        el('div', { className: 'field' }, [el('span', { className: 'field__label', text: 'Setup key' }), el('div', { className: 'otp-key' }, [Portal.copyable(key.match(/.{1,4}/g).join(' '), { label: 'Copy setup key' })])]),
        el('div', { className: 'field' }, [el('span', { className: 'field__label', text: 'Setup link (otpauth)' }), el('div', { className: 'otp-key' }, [Portal.copyable(uri, { label: 'Copy setup link' })])]),
        el('div', { className: 'field' }, [el('span', { className: 'field__label', text: 'Current code (preview)' }), live, el('p', { className: 'field__help', text: 'Prototype only: the code your app should be showing right now. A real setup never displays it.' })]),
        el('div', { className: 'field' }, [el('label', { className: 'field__label', text: 'Code from your app', attrs: { for: 'otp-verify' } }), input]),
      ],
    });
    stop = liveCode(secret, live);
    input.addEventListener('input', () => { input.value = input.value.replace(/[^\d ]/g, ''); Portal.fieldError(input, ''); });
    drawer.setFooter([
      btn('Cancel', { attrs: { 'data-dialog-close': '' } }),
      btn('Verify and turn on', { variant: 'primary', onClick: async (event) => {
        const typed = input.value.replace(/\s/g, '');
        if (!/^\d{6}$/.test(typed)) { Portal.fieldError(input, 'Enter the 6 digits your app shows.'); input.focus(); return; }
        const button = event.currentTarget;
        button.setAttribute('aria-busy', 'true');
        const c = counterNow();
        const valid = (await Promise.all([c - 1, c, c + 1].map((n) => totp(secret, n)))).includes(typed); // ±1 step for clock drift
        button.removeAttribute('aria-busy');
        if (!valid) { Portal.fieldError(input, 'That code didn’t match. Check the time on your phone and try the newest code.'); input.select(); return; }
        state.enabled = true;
        state.secret = key;
        syncStatus();
        drawer.close();
        Portal.toast('Authenticator app turned on');
        if (!state.hasBackup) window.setTimeout(openBackup, 400);
      } }),
    ]);
    input.focus();
  }

  /* Backup codes ----------------------------------------------------------------------------- */
  function backupCodes() {
    return Array.from({ length: 10 }, () => {
      const digits = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
      return `${digits.slice(0, 4)}-${digits.slice(4)}`;
    });
  }
  async function openBackup() {
    if (state.hasBackup) {
      const ok = await Portal.confirm({ title: 'Generate new backup codes?', message: 'Your current backup codes stop working straight away.', confirmLabel: 'Generate new codes', tone: 'danger' });
      if (!ok) return;
    }
    const codes = backupCodes();
    const text = `${ISSUER} backup codes for ${ACCOUNT}\nEach code works once.\n\n${codes.join('\n')}\n`;
    const download = () => {
      const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
      const link = el('a', { attrs: { href: url, download: 'orange-card-backup-codes.txt' } });
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    state.hasBackup = true;
    Portal.drawer.open({
      title: 'Backup codes',
      subtitle: 'Shown once. Store them somewhere safe, like a password manager.',
      modal: true,
      body: [
        el('div', { className: 'note' }, [iconEl('info'), el('span', { text: 'Each code signs you in once if you lose access to your authenticator app.' })]),
        el('ol', { className: 'otp-codes u-mono' }, codes.map((code) => el('li', { text: code }))),
      ],
      footer: [
        btn('Download .txt', { iconName: 'download', onClick: download }),
        el('button', { className: 'btn', attrs: { type: 'button', 'data-copy': text, 'data-copy-toast': 'Backup codes copied' } }, [iconEl('copy'), 'Copy all']),
        btn('Done', { variant: 'primary', attrs: { 'data-dialog-close': '' } }),
      ],
    });
  }

  /* Support verification code -------------------------------------------------------------- */
  function openSupportCode() {
    const host = el('div');
    let timer;
    const generate = () => {
      const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
      const expires = Date.now() + SUPPORT_TTL * 1000;
      const left = el('span', { className: 't-meta' });
      const bar = el('span', { className: 'otp-live__bar' });
      host.replaceChildren(el('div', { className: 'otp-live' }, [
        el('span', { className: 'otp-live__code u-num' }, [spaced(code)]),
        el('span', { className: 'otp-live__track' }, [bar]),
        left,
        el('div', { className: 'otp-live__actions' }, [Portal.copyable(code, { label: 'Copy code' })]),
      ]));
      Portal.animateSwap(host);
      window.clearInterval(timer);
      const tick = () => {
        const s = Math.max(0, Math.round((expires - Date.now()) / 1000));
        bar.style.setProperty('--left', String(s / SUPPORT_TTL));
        left.textContent = s ? `Expires in ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : 'Expired. Generate a new code.';
        host.classList.toggle('is-expired', !s);
        if (!s) window.clearInterval(timer);
      };
      tick();
      timer = window.setInterval(tick, 1000);
    };
    Portal.drawer.open({
      title: 'Support verification code',
      subtitle: 'Read this code to the support agent. Never share it with anyone else.',
      modal: true,
      onClose: () => window.clearInterval(timer),
      body: [host],
      footer: [btn('Generate new code', { iconName: 'rotate', onClick: generate }), btn('Done', { variant: 'primary', attrs: { 'data-dialog-close': '' } })],
    });
    generate();
  }

  $('[data-otp-setup]')?.addEventListener('click', openSetup);
  $('[data-otp-backup]')?.addEventListener('click', openBackup);
  $('[data-otp-support]')?.addEventListener('click', openSupportCode);
  syncStatus();
})();
