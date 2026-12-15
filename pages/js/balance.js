/*
 * Partner Balance: the USDT the partner holds with us in advance, one balance per network (GET /cards/balance
 * items[{ network, currency, balance, lastMovementAt }]), where to pay in (GET /cards/balance/prefunding-address?network=
 * → { address, memo }) and every movement (GET /cards/balance/statement). Card orders paid "from your balance" are
 * taken from it the moment they are placed. Any amount, any number of times, no expiry; credited once the network
 * confirms the payment (there is no pending figure); a balance cannot be withdrawn.
 * Deep link: ?network=TRON filters the statement.
 */
(function () {
  'use strict';

  const Portal = window.Portal;
  const { el, btn, iconEl, fmt } = Portal;
  const { balance } = Portal.data.cards;
  const $ = (s, scope = document) => scope.querySelector(s);

  const KIND = { PREFUNDING_PAYMENT: 'Money you paid in', ORDER_PAYMENT: 'Order paid', ORDER_RETURN: 'Order returned', STAFF_ADJUSTMENT: 'Correction by our staff' };
  const KIND_TONE = { PREFUNDING_PAYMENT: 'paid', ORDER_PAYMENT: 'draft', ORDER_RETURN: 'refunded', STAFF_ADJUSTMENT: 'pending' };
  const signed = (m) => (m.direction === 'CREDIT' ? m.amount : -m.amount);
  const NETWORK_NAME = { TRON: 'TRON (TRC-20)', BSC: 'BNB Smart Chain (BEP-20)' };
  const networkMark = (network, text) => el('span', { className: 'issuer-mark' }, [iconEl(network === 'BSC' ? 'bsc' : 'tron'), text]);
  const money = (v) => fmt.money(Math.abs(v).toFixed(2));
  const filters = { q: '', network: '', kind: '' };
  const params = new URLSearchParams(window.location.search);
  if (balance.wallets.some((w) => w.network === params.get('network'))) filters.network = params.get('network');

  /* KPIs ------------------------------------------------------------------------------ */
  function renderKpis() {
    const set = (key, value, meta) => { $(`[data-kpi="${key}"]`).textContent = value; $(`[data-kpi-meta="${key}"]`).textContent = meta; };
    set('total', `${money(balance.total())} USDT`, 'Across all networks');
    set('wallets', `${balance.wallets.filter((w) => w.balance > 0).length} of ${balance.wallets.length}`, 'A spent-down wallet stays listed');
    set('movements', fmt.count(balance.movements.length), balance.movements[0] ? `Last ${fmt.dateTime(balance.movements[0].time)}` : 'None yet');
  }
  Portal.lazy.register('balance-kpis', { fetch: () => Portal.request(balance), render: renderKpis });

  /* Wallets ----------------------------------------------------------------------------- */
  const addressRow = (value, label) => el('div', { className: 'bal-address' }, [el('span', { className: 'u-mono', text: value }), btn('Copy', { size: 'sm', iconName: 'copy', attrs: { 'data-copy': value, 'aria-label': label } })]);

  function addFunds(w) {
    const drawer = Portal.drawer.open({ title: `Add funds · ${w.label}`, subtitle: 'Credited to your balance once the network confirms the payment' });
    const { address, memo } = w.prefunding;
    drawer.setBody([
      el('div', { className: 'field' }, [el('span', { className: 'field__label', text: 'Your address on this network' }), addressRow(address, 'Copy address')]),
      memo ? el('div', { className: 'field' }, [el('span', { className: 'field__label', text: 'Memo — send it with every payment or it cannot be matched' }), addressRow(memo, 'Copy memo')]) : null,
      el('div', { className: 'note note--warning' }, [iconEl('alert'), el('div', {}, [el('b', { text: 'Read before you send' }), el('ul', { className: 'bal-facts' }, [
        el('li', { text: `Send ${w.currency} only, on ${NETWORK_NAME[w.network]}. The same address exists on other networks of its family; a payment sent there is not credited.` }),
        el('li', { text: 'Any amount, as often as you like. The address is yours alone and does not expire.' }),
        el('li', { text: 'Each payment is credited once its network confirms it. There is no pending figure until then.' }),
        el('li', { text: 'A balance is spent on card orders. It cannot be withdrawn.' }),
      ])])]),
    ]);
    drawer.setFooter([el('span', { className: 'toolbar__spacer' }), btn('Done', { variant: 'primary', attrs: { 'data-dialog-close': '' } })]);
  }

  function walletCard(w) {
    const last = balance.movements.find((m) => m.network === w.network);
    const { address, memo } = w.prefunding;
    return el('article', { className: 'card bal-wallet', attrs: { 'aria-label': w.label } }, [
      el('div', { className: 'card__head' }, [
        el('div', {}, [el('h3', { className: 'card__title' }, [networkMark(w.network, w.label)]), el('p', { className: 't-meta', text: NETWORK_NAME[w.network] })]),
        el('div', { className: 'bal-wallet__amount' }, [el('span', { className: 'bal-wallet__label', text: 'Your balance' }), el('span', { className: 'bal-wallet__value' }, [money(w.balance), el('small', { text: 'USDT' })])]),
      ]),
      el('div', { className: 'card__body bal-wallet__body' }, [
        el('div', { className: 'bal-address' }, [el('span', { className: 'u-mono', text: address }), btn('Copy', { size: 'sm', variant: 'ghost', iconName: 'copy', attrs: { 'data-copy': address, 'aria-label': `Copy ${w.label} address` } })]),
        memo ? el('p', { className: 't-meta', text: `Memo ${memo} — send it with every payment.` }) : null,
        el('p', { className: 't-meta', text: last ? `Last movement ${fmt.dateTime(w.lastMovementAt)} · ${KIND[last.type]} ${last.direction === 'CREDIT' ? '+' : '−'}${money(last.amount)} ${w.currency}` : 'No movements yet. Send USDT to the address above to get started.' }),
      ]),
      el('div', { className: 'bal-wallet__actions' }, [
        btn('Add funds', { size: 'sm', variant: 'primary', iconName: 'plus', onClick: () => addFunds(w) }),
        btn('View statement', { size: 'sm', onClick: () => { filters.network = w.network; syncControls(); apply(); $('[data-table]').scrollIntoView({ behavior: 'smooth', block: 'start' }); } }),
      ]),
    ]);
  }
  const renderWallets = () => $('[data-wallets]').replaceChildren(...balance.wallets.map(walletCard));
  Portal.lazy.register('wallets', { fetch: () => Portal.request(balance), render: renderWallets });

  /* Statement --------------------------------------------------------------------------- */
  const table = Portal.dataTable($('[data-table]'), {
    pageSize: 12,
    rowLabel: (m) => `${KIND[m.type]} ${m.amount} USDT`,
    empty: { icon: 'wallet', title: 'No movements match these filters', text: 'Pay money into one of the wallets above to get started, or clear the filters.' },
    columns: [
      { label: 'When', filter: { type: 'date', value: (m) => m.time }, render: (m) => el('span', { className: 'u-muted', text: fmt.dateTime(m.time) }) },
      { label: 'What', filter: { type: 'options', value: (m) => m.type, label: (k) => KIND[k] }, render: (m) => Portal.badge(KIND_TONE[m.type], KIND[m.type]) },
      { label: 'Network', filter: { type: 'options', value: (m) => m.network }, render: (m) => networkMark(m.network, m.network) },
      { label: 'Amount', num: true, filter: { type: 'number', value: signed }, render: (m) => el('span', { className: `u-num${m.direction === 'CREDIT' ? ' bal-amount--in' : ''}`, text: `${m.direction === 'CREDIT' ? '+' : '−'}${money(m.amount)} ${m.currency}` }) },
      { label: 'Balance after', num: true, filter: { type: 'number', value: (m) => m.after }, render: (m) => el('span', { className: 'u-num', text: `${money(m.after)} USDT` }) },
      { label: 'Reference', filter: { type: 'text', value: (m) => m.orderId || m.txId || '' }, render: (m) => (m.orderId
        ? el('a', { className: 'inline-link u-mono', text: `${m.orderId.slice(0, 8)}…`, attrs: { href: `card-orders.html?order=${encodeURIComponent(m.orderId)}`, title: m.orderId } })
        : m.txId ? Portal.copyable(`${m.txId.slice(0, 10)}…${m.txId.slice(-6)}`, { label: 'Copy transaction id' }) : el('span', { className: 'u-muted', text: '—' })) },
    ],
  });

  function apply() {
    const q = filters.q.trim().toLowerCase();
    table.setRows(balance.movements.filter((m) => (!filters.network || m.network === filters.network) && (!filters.kind || m.type === filters.kind) && (!q || `${m.id} ${m.txId || ''} ${m.orderId || ''}`.toLowerCase().includes(q))));
  }
  function syncControls() {
    $('[data-filter="q"]').value = filters.q;
    $('[data-filter="network"]').value = filters.network;
    $('[data-filter="kind"]').value = filters.kind;
  }
  let timer;
  $('[data-filter="q"]').addEventListener('input', (e) => { window.clearTimeout(timer); timer = window.setTimeout(() => { filters.q = e.target.value; apply(); }, 150); });
  ['network', 'kind'].forEach((key) => $(`[data-filter="${key}"]`).addEventListener('change', (e) => { filters[key] = e.target.value; apply(); }));
  Portal.lazy.register('statement', { fetch: () => Portal.request(balance.movements), render: () => { syncControls(); apply(); } });

  $('[data-export]').addEventListener('click', () => Portal.downloadCsv('balance-statement.csv', [
    { label: 'entry_id', value: (m) => m.id }, { label: 'occurred_at', value: (m) => m.time }, { label: 'type', value: (m) => m.type }, { label: 'direction', value: (m) => m.direction },
    { label: 'network', value: (m) => m.network }, { label: 'currency', value: (m) => m.currency }, { label: 'amount', value: (m) => String(m.amount) },
    { label: 'balance_after', value: (m) => String(m.after) }, { label: 'order_id', value: (m) => m.orderId || '' }, { label: 'transaction_id', value: (m) => m.txId || '' },
  ], table.rows));
  $('[data-refresh]').addEventListener('click', async (e) => {
    const b = e.currentTarget;
    b.setAttribute('aria-busy', 'true');
    await Portal.request(balance, { delay: 500 });
    b.removeAttribute('aria-busy');
    renderKpis(); renderWallets(); apply();
    Portal.toast('Balance refreshed');
  });
})();
