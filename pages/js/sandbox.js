/*
 * Payment Sandbox: one test payment from a form, as in the real portal's "Payments (Sandbox)".
 * Runs with the session in Test mode (no pasted API key). Shows the POST /payments body and a sample 201 answer
 * with next[0]. Replace the sample answer with the real Test API call (docs/API.md 8.3).
 */
(function () {
  'use strict';

  const { el, fmt } = Portal;
  const $ = (s) => document.querySelector(s);
  const offerings = Portal.paymentOfferings || [];
  const form = $('[data-sandbox-form]');
  const offeringSelect = $('[data-offering]');
  const currencySelect = $('[data-currency]');
  const hex = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('');

  offeringSelect.replaceChildren(...offerings.map((o) => el('option', { text: `${o.label} · ${o.provider}`, attrs: { value: o.id } })));
  const current = () => offerings.find((o) => o.id === offeringSelect.value) || offerings[0];

  function syncOffering() {
    const o = current();
    currencySelect.replaceChildren(...o.currencies.map((c) => el('option', { text: c, attrs: { value: c } })));
    $('[data-offering-help]').textContent = `${o.desc}. ${o.currencies.join(' or ')}${o.min ? `, minimum ${o.min}` : ''}. ${o.id}`;
  }
  offeringSelect.addEventListener('change', syncOffering);
  syncOffering();

  const code = (value) => el('div', { className: 'code' }, [el('pre', { text: JSON.stringify(value, null, 2) })]);

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const o = current();
    const amountInput = form.elements.amount;
    const amount = amountInput.value.trim();
    const valid = /^\d{1,20}(\.\d{1,18})?$/.test(amount) && Number(amount) > 0;
    const belowMin = valid && o.min && Number(amount) < Number(o.min);
    Portal.fieldError(amountInput, !valid ? 'Enter an amount, like 25.00.' : belowMin ? `The minimum for this offering is ${o.min} ${currencySelect.value}.` : '');
    if (!valid || belowMin) { amountInput.focus(); return; }

    const requestId = `sandbox-${hex(4)}`;
    const body = {
      offeringId: o.id, requestId, amount, currency: currencySelect.value,
      ...(form.elements.reference.value.trim() ? { referenceId: form.elements.reference.value.trim() } : {}),
      ...(form.elements.email.value.trim() ? { customer: { email: form.elements.email.value.trim() } } : {}),
      ...(o.next === 'DISPLAY_ADDRESS' ? { providerParams: { chain: 'TRON' } } : {}),
    };
    const next = o.next === 'REDIRECT'
      ? { type: 'REDIRECT', url: `https://sandbox.pay.example/c/${hex(10)}` }
      : { type: 'DISPLAY_ADDRESS', address: `T${hex(17).slice(0, 33)}`, chain: 'TRON', amount: (Number(amount) + 1).toFixed(2), currency: 'USDT' };
    const answer = { requestId, status: 'PENDING', amount, currency: body.currency, offeringId: o.id, next: [next] };

    $('[data-result-status]').replaceChildren(Portal.badge('pending'));
    $('[data-result-body]').replaceChildren(
      el('dl', { className: 'kv' }, [
        el('dt', { text: 'Request ID' }), el('dd', {}, [Portal.copyable(requestId)]),
        el('dt', { text: 'Amount' }), el('dd', { text: `${fmt.money(amount)} ${body.currency}` }),
        el('dt', { text: 'Next step' }), el('dd', {}, [next.type === 'REDIRECT' ? Portal.copyable(next.url, { label: 'Copy payment page URL' }) : el('span', { text: `Send ${next.amount} USDT on TRON to ${next.address}` })]),
      ]),
      el('p', { className: 'field__label', text: 'Request · POST /payments (Test mode)' }), code(body),
      el('p', { className: 'field__label', text: 'Answer · 201 Created (sample)' }), code(answer),
    );
    const result = $('[data-result]');
    result.hidden = false;
    result.scrollIntoView({ behavior: 'smooth', block: 'start' });
    Portal.toast('Test payment created');
  });
})();
