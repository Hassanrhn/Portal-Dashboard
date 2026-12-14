/*
 * Create payment drawer (opened by any [data-create-payment] button).
 * Steps: details → review (with the POST /payments body) → created (renders next[0]).
 * Body: offeringId, requestId (partner key), referenceId?, amount (≤20 integer digits, ≤18 decimals, a string),
 * currency, providerParams?, forwarding? (PROVIDER | BLOCKCHAIN_RAIL). Money is kept as a decimal string.
 */
(function () {
  'use strict';

  const Portal = window.Portal;
  const { el, btn, iconEl } = Portal;

  /* Pay-in offerings, as GET /payments/options lists them (cache for minutes). `next` is next[0].type the payment answers with.
     ForumPay invoices in USD or EUR (the customer pays USDT); Crossmint's card on-ramp is USD only. */
  const OFFERINGS = [
    { id: 'CROSSMINT.ONRAMP.EXTERNAL_WALLET.PAYIN', label: 'Card payment', provider: 'Crossmint', method: 'FIAT_CARD', currencies: ['USD'], min: null, next: 'REDIRECT', desc: 'Customer pays by card on a hosted page' },
    { id: 'FORUMPAY.PAYMENT_LINK.CRYPTOCURRENCY.PAYIN', label: 'Payment link, crypto', provider: 'ForumPay', method: 'CRYPTO', currencies: ['USD', 'EUR'], min: '1.00', next: 'REDIRECT', desc: 'Customer picks a coin on ForumPay\'s page' },
    { id: 'FORUMPAY.PAYMENT_LINK.FIAT_CURRENCY.PAYIN', label: 'Payment link, card', provider: 'ForumPay', method: 'FIAT_CARD', currencies: ['USD', 'EUR'], min: '15.00', next: 'REDIRECT', desc: 'Customer pays by card on ForumPay\'s page' },
    { id: 'FORUMPAY.PAYMENT_API.START_PAYMENT.PAYIN', label: 'Direct crypto payment', provider: 'ForumPay', method: 'CRYPTO', currencies: ['USD', 'EUR'], min: '5.00', next: 'DISPLAY_ADDRESS', desc: 'Customer sends USDT to an address on the network you choose', cancel: true },
  ];
  /* ForumPay's paymentType per network, and a sample network fee the customer pays on top. */
  const NETWORKS = [
    { chain: 'POLYGON', name: 'Polygon', paymentType: 'USDT_POLYGON', fee: 0.05 },
    { chain: 'TRON', name: 'Tron', paymentType: 'USDT_TRC20', fee: 1 },
    { chain: 'ETHEREUM', name: 'Ethereum', paymentType: 'USDT', fee: 1.8 },
  ];
  const AMOUNT = /^\d{1,20}(\.\d{1,18})?$/;
  const REQUEST_ID = /^[A-Za-z0-9_-]{1,64}$/;
  const REFERENCE = /^[A-Za-z0-9_-]{1,64}$/;
  const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i;
  const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;
  const randomHex = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('');

  function field(id, labelText, control, help) {
    return el('div', { className: 'field' }, [
      el('label', { className: 'field__label', text: labelText, attrs: { for: id } }),
      control,
      help && el('p', { className: 'field__help', text: help }),
    ]);
  }

  function open() {
    const values = { offering: OFFERINGS[0].id, amount: '', currency: 'USD', requestId: `ORDER-${randomHex(3).toUpperCase()}`, reference: '', email: '', chain: 'POLYGON', clientIp: '', forwarding: 'PROVIDER' };
    const drawer = Portal.drawer.open({ title: 'Create payment', subtitle: 'Request a pay-in through one offering (POST /payments).', modal: true });
    const isTest = () => document.documentElement.dataset.env === 'test';
    const offering = () => OFFERINGS.find((o) => o.id === values.offering);
    const network = () => NETWORKS.find((n) => n.chain === values.chain);

    /* The request body, as POST /payments takes it. No description or customer at the top level. */
    function body() {
      const o = offering();
      const providerParams = o.next === 'DISPLAY_ADDRESS'
        ? { paymentType: network().paymentType, clientIp: values.clientIp }
        : (o.provider === 'Crossmint' && values.email ? { customerEmail: values.email } : null);
      return {
        offeringId: o.id, requestId: values.requestId, ...(values.reference ? { referenceId: values.reference } : {}),
        amount: values.amount, currency: values.currency, ...(providerParams ? { providerParams } : {}),
        ...(values.forwarding !== 'PROVIDER' ? { forwarding: values.forwarding } : {}),
      };
    }

    function detailsStep() {
      const offeringCards = el('div', { className: 'radio-cards', attrs: { role: 'radiogroup', 'aria-label': 'Offering' } }, OFFERINGS.map((o) => el('label', { className: 'radio-card' }, [
        el('input', { attrs: { type: 'radio', name: 'offering', value: o.id, checked: o.id === values.offering } }),
        el('span', { className: 'radio-card__body' }, [
          el('span', { className: 'radio-card__title', text: `${o.label} · ${o.provider}` }),
          el('span', { className: 'radio-card__desc', text: `${o.desc}. ${o.currencies.join(' or ')}${o.min ? `, minimum ${o.min}` : ''}.` }),
          el('span', { className: 'chip chip--mono', text: o.id }),
        ]),
        el('span', { className: 'radio-card__dot', attrs: { 'aria-hidden': 'true' } }),
      ])));
      const currency = el('select', { className: 'select select--block', attrs: { id: 'cp-currency', name: 'currency' } });
      const amount = el('input', { className: 'input u-num', attrs: { id: 'cp-amount', name: 'amount', inputmode: 'decimal', placeholder: '25.00', autocomplete: 'off', maxlength: '39', value: values.amount } });
      const requestId = el('input', { className: 'input', attrs: { id: 'cp-request', name: 'requestId', maxlength: '64', autocomplete: 'off', value: values.requestId } });
      const reference = el('input', { className: 'input', attrs: { id: 'cp-reference', name: 'reference', placeholder: 'INV-10493', maxlength: '64', autocomplete: 'off', value: values.reference } });
      const email = el('input', { className: 'input', attrs: { id: 'cp-email', name: 'email', type: 'email', placeholder: 'customer@example.com', maxlength: '254', autocomplete: 'off', value: values.email } });
      const chain = el('select', { className: 'select select--block', attrs: { id: 'cp-chain', name: 'chain' } }, NETWORKS.map((n) => el('option', { text: `USDT on ${n.name}`, attrs: { value: n.chain, selected: n.chain === values.chain } })));
      const clientIp = el('input', { className: 'input u-mono', attrs: { id: 'cp-ip', name: 'clientIp', placeholder: '203.0.113.42', maxlength: '15', autocomplete: 'off', value: values.clientIp } });
      const forwarding = el('select', { className: 'select select--block', attrs: { id: 'cp-forwarding', name: 'forwarding' } }, [
        el('option', { text: 'Stays at the provider (PROVIDER)', attrs: { value: 'PROVIDER' } }),
        el('option', { text: 'Paid out to you on the blockchain rail (BLOCKCHAIN_RAIL)', attrs: { value: 'BLOCKCHAIN_RAIL' } }),
      ]);
      forwarding.value = values.forwarding;
      const emailField = el('div', { className: 'span-2' }, [field('cp-email', 'Customer email (optional, providerParams.customerEmail)', email)]);
      const cryptoFields = el('div', { className: 'span-2 form-grid form-grid--2' }, [
        field('cp-chain', 'Network', chain, 'Sent as providerParams.paymentType.'),
        field('cp-ip', "Customer's IP address", clientIp, 'Their public IPv4 address (providerParams.clientIp).'),
      ]);
      const sync = () => {
        const o = offering();
        currency.replaceChildren(...o.currencies.map((c) => el('option', { text: c, attrs: { value: c, selected: c === values.currency } })));
        values.currency = currency.value;
        emailField.hidden = o.provider !== 'Crossmint';
        cryptoFields.hidden = o.next !== 'DISPLAY_ADDRESS';
      };
      sync();
      offeringCards.addEventListener('change', (event) => { values.offering = event.target.value; sync(); });

      drawer.setBody([
        isTest() ? null : el('div', { className: 'note' }, [iconEl('info'), el('span', { text: 'You are in Live mode. This creates a real payment request. Turn on Test mode in the header to try it safely.' })]),
        el('div', { className: 'drawer__section' }, [el('p', { className: 'drawer__section-title', text: 'Offering' }), offeringCards]),
        el('div', { className: 'form-grid form-grid--2' }, [
          field('cp-amount', 'Amount', amount),
          field('cp-currency', 'Currency', currency),
          field('cp-request', 'Request ID', requestId, 'Your own unique key for this payment. Reuse it to read the payment; never retry under a new one.'),
          field('cp-reference', 'Reference (optional)', reference, 'Your order or invoice number.'),
          cryptoFields,
          emailField,
          el('div', { className: 'span-2' }, [field('cp-forwarding', 'Where the money goes', forwarding, 'BLOCKCHAIN_RAIL only on an offering that allows it, in USD.')]),
        ]),
      ]);

      const next = btn('Review', { variant: 'primary', onClick: () => {
        Object.assign(values, { amount: amount.value.trim(), currency: currency.value, requestId: requestId.value.trim(), reference: reference.value.trim(), email: email.value.trim(), chain: chain.value, clientIp: clientIp.value.trim(), forwarding: forwarding.value });
        const o = offering();
        const taken = (Portal.data && Portal.data.payments || []).some((p) => p.id === values.requestId);
        const direct = o.next === 'DISPLAY_ADDRESS';
        const checks = [
          Portal.fieldError(amount, !AMOUNT.test(values.amount) || Number(values.amount) <= 0 ? 'Enter an amount like 25.00 (up to 20 digits, 18 decimals).' : o.min && Number(values.amount) < Number(o.min) ? `The minimum for this offering is ${o.min} ${values.currency}.` : ''),
          Portal.fieldError(requestId, !REQUEST_ID.test(values.requestId) ? 'Use letters, numbers, - or _.' : taken ? 'That request ID is taken (409). Read that payment instead; use a new ID only for a new payment.' : ''),
          Portal.fieldError(reference, !values.reference || REFERENCE.test(values.reference) ? '' : 'Use letters, numbers, - or _.'),
          Portal.fieldError(email, emailField.hidden || !values.email || EMAIL.test(values.email) ? '' : 'Enter a valid email address or leave it empty.'),
          Portal.fieldError(clientIp, !direct || IPV4.test(values.clientIp) ? '' : "Enter the customer's public IPv4 address, like 203.0.113.42."),
          Portal.fieldError(forwarding, values.forwarding === 'PROVIDER' || values.currency === 'USD' ? '' : 'Forwarding to the blockchain rail works in USD only.'),
        ];
        if (checks.every(Boolean)) reviewStep();
        else drawer.body.querySelector('[aria-invalid="true"]')?.focus();
      } });
      drawer.setFooter([btn('Cancel', { attrs: { 'data-dialog-close': '' } }), next]);
      amount.focus();
    }

    function reviewStep() {
      const o = offering();
      const amountText = `${Portal.fmt.money(values.amount)} ${values.currency}`;
      drawer.setBody([
        el('div', { className: 'amount-hero' }, [el('span', { className: 'amount-hero__value', text: Portal.fmt.money(values.amount) }), el('span', { className: 'amount-hero__currency', text: values.currency })]),
        el('dl', { className: 'kv' }, [
          ['Offering', o.id], ['Provider', o.provider], ['Method', o.method], ['Request ID', values.requestId], ['Reference', values.reference || 'None'],
          ['Environment', isTest() ? 'Test' : 'Live'], ['Next step', o.desc],
        ].flatMap(([k, v]) => [el('dt', { text: k }), el('dd', { text: v })])),
        Portal.codePanel('POST /payments', body()),
        el('p', { className: 't-meta', text: 'The payment starts as Pending. Read GET /payments/{requestId} (or wait for the webhook) to learn the outcome; fulfil only on PAID.' }),
      ]);
      const create = btn(`Create ${amountText}`, { variant: 'neutral', onClick: async () => {
        create.setAttribute('aria-busy', 'true');
        await Portal.request(null, { delay: 700 });
        createdStep();
      } });
      drawer.setFooter([btn('Back', { onClick: detailsStep }), create]);
      create.focus();
    }

    /* Renders next[0] of the 201 answer: a redirect URL, or an address with the exact amount and network. */
    function createdStep() {
      const o = offering();
      const n = network();
      const next = o.next === 'REDIRECT'
        ? { type: 'REDIRECT', url: o.provider === 'ForumPay' ? `https://widget.forumpay.com/pay/order?id=${randomHex(8)}` : `https://pay-api.the-block.com/c/${randomHex(12)}` }
        : { type: 'DISPLAY_ADDRESS', address: n.chain === 'TRON' ? `T${randomHex(17).slice(0, 33)}` : `0x${randomHex(20)}`, chain: n.chain, chainName: n.name, amount: (Number(values.amount) + n.fee).toFixed(2) };
      const rows = [
        ['Request ID', Portal.copyable(values.requestId)],
        ['Status', Portal.badge('pending')],
        ['Invoice', `${Portal.fmt.money(values.amount)} ${values.currency}`],
        ['Reference', values.reference || 'None'],
        ['Next step', next.type],
        ...(next.type === 'REDIRECT'
          ? [['Send the customer to', Portal.copyable(next.url, { label: 'Copy payment page URL' })]]
          : [['Address', Portal.copyable(next.address, { label: 'Copy address' })], ['Exact amount to send', el('b', { text: `${next.amount} USDT` })], ['Network', next.chainName]]),
      ];
      drawer.setTitle('Payment created');
      drawer.setBody([
        el('div', { className: 'note note--success' }, [iconEl('check-circle'), el('span', { text: `Payment created${isTest() ? ' in Test mode' : ''}. It is Pending until the provider reports an outcome.` })]),
        el('dl', { className: 'kv' }, rows.flatMap(([k, v]) => [el('dt', { text: k }), el('dd', {}, [v])])),
        next.type === 'REDIRECT'
          ? el('p', { className: 't-meta', text: 'Open it as a full-page redirect or a new tab, never in an iframe. The link is single-use; arriving back on your page is not proof of payment.' })
          : el('div', { className: 'note note--warning' }, [iconEl('alert'), el('span', { text: `Send only USDT on ${next.chainName} to this address. Any other token or network will be lost. Show the customer ${next.amount} USDT (the network fee is included), never the invoice amount.` })]),
        Portal.codePanel('next[0]', next),
      ]);
      drawer.setFooter([
        el('a', { className: 'btn', attrs: { href: 'transactions.html' } }, ['View transactions']),
        btn('Done', { variant: 'primary', attrs: { 'data-dialog-close': '' } }),
      ]);
      Portal.toast('Payment created');
    }

    detailsStep();
  }

  Portal.createPayment = open;
  Portal.paymentOfferings = OFFERINGS;
  document.addEventListener('click', (event) => {
    if (event.target.closest('[data-create-payment]')) open();
  });
})();
