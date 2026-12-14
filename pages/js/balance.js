/*
 * Balance: the partner's prepaid USDT wallets (one per network) and the statement of every deposit,
 * order paid from the balance and refund (GET /cards/balance, GET /cards/balance/statement).
 * Card orders paid "from your balance" are taken from these wallets the moment they are placed.
 * Deep link: ?network=TRON filters the statement.
 */
(function () {
  'use strict';

  const Portal = window.Portal;
  const { el, btn, iconEl, fmt } = Portal;
  const { balance } = Portal.data.cards;
  const $ = (s, scope = document) => scope.querySelector(s);

  const KIND = { deposit: 'Deposit', card_order: 'New card', top_up: 'Top-up', refund: 'Refund' };
  const KIND_TONE = { deposit: 'paid', card_order: 'draft', top_up: 'open', refund: 'refunded' };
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
  function addFunds(w) {
    const drawer = Portal.drawer.open({ title: `Add funds · ${w.label}`, subtitle: 'Money arrives in this wallet after the network confirms it' });
    drawer.setBody([
      el('div', { className: 'field' }, [el('span', { className: 'field__label', text: 'Your deposit address' }), el('div', { className: 'bal-address' }, [el('span', { className: 'u-mono', text: w.address }), btn('Copy', { size: 'sm', iconName: 'copy', attrs: { 'data-copy': w.address } })])]),
      el('div', { className: 'note note--warning' }, [iconEl('alert'), el('div', {}, [el('b', { text: 'Read before you send' }), el('ul', { className: 'bal-facts' }, [
        el('li', { text: `Send USDT only, on ${NETWORK_NAME[w.network]}. Other coins or networks are lost.` }),
        el('li', { text: `At least ${w.minDeposit} USDT. Smaller amounts are not credited.` }),
        el('li', { text: `Credited after ${w.confirmations} network confirmations, usually a few minutes.` }),
        el('li', { text: 'This address is yours and does not change. You can reuse it for every deposit.' }),
      ])])]),
    ]);
    drawer.setFooter([el('span', { className: 'toolbar__spacer' }), btn('Done', { variant: 'primary', attrs: { 'data-dialog-close': '' } })]);
  }

  function walletCard(w) {
    const last = balance.movements.find((m) => m.network === w.network);
    return el('article', { className: 'card bal-wallet', attrs: { 'aria-label': w.label } }, [
      el('div', { className: 'card__head' }, [
        el('div', {}, [el('h3', { className: 'card__title' }, [networkMark(w.network, w.label)]), el('p', { className: 't-meta', text: NETWORK_NAME[w.network] })]),
        el('div', { className: 'bal-wallet__amount' }, [el('span', { className: 'bal-wallet__label', text: 'Your balance' }), el('span', { className: 'bal-wallet__value' }, [money(w.balance), el('small', { text: 'USDT' })])]),
      ]),
      el('div', { className: 'card__body bal-wallet__body' }, [
        el('div', { className: 'bal-address' }, [el('span', { className: 'u-mono', text: w.address }), btn('Copy', { size: 'sm', variant: 'ghost', iconName: 'copy', attrs: { 'data-copy': w.address, 'aria-label': `Copy ${w.label} deposit address` } })]),
        el('p', { className: 't-meta', text: last ? `Last movement ${fmt.dateTime(last.time)} · ${KIND[last.kind]} ${last.amount > 0 ? '+' : '−'}${money(last.amount)} USDT` : 'No movements yet. Send USDT to the address above to get started.' }),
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
    rowLabel: (m) => `${KIND[m.kind]} ${m.amount} USDT`,
    empty: { icon: 'wallet', title: 'No movements match these filters', text: 'Pay money into one of the wallets above to get started, or clear the filters.' },
    columns: [
      { label: 'When', filter: { type: 'date', value: (m) => m.time }, render: (m) => el('span', { className: 'u-muted', text: fmt.dateTime(m.time) }) },
      { label: 'What', filter: { type: 'options', value: (m) => m.kind, label: (k) => KIND[k] }, render: (m) => Portal.badge(KIND_TONE[m.kind], KIND[m.kind]) },
      { label: 'Network', filter: { type: 'options', value: (m) => m.network }, render: (m) => networkMark(m.network, m.network) },
      { label: 'Amount', num: true, filter: { type: 'number', value: (m) => m.amount }, render: (m) => el('span', { className: `u-num${m.amount > 0 ? ' bal-amount--in' : ''}`, text: `${m.amount > 0 ? '+' : '−'}${money(m.amount)} USDT` }) },
      { label: 'Balance after', num: true, filter: { type: 'number', value: (m) => m.after }, render: (m) => el('span', { className: 'u-num', text: `${money(m.after)} USDT` }) },
      { label: 'Reference', filter: { type: 'text', value: (m) => m.reference }, render: (m) => (m.orderId
        ? el('a', { className: 'inline-link u-mono', text: m.reference, attrs: { href: `card-orders.html?order=${encodeURIComponent(m.orderId)}` } })
        : Portal.copyable(`${m.reference.slice(0, 10)}…${m.reference.slice(-6)}`, { label: 'Copy transaction hash' })) },
    ],
  });

  function apply() {
    const q = filters.q.trim().toLowerCase();
    table.setRows(balance.movements.filter((m) => (!filters.network || m.network === filters.network) && (!filters.kind || m.kind === filters.kind) && (!q || `${m.reference} ${m.orderId || ''}`.toLowerCase().includes(q))));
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
    { label: 'time', value: (m) => m.time }, { label: 'type', value: (m) => m.kind.toUpperCase() }, { label: 'network', value: (m) => m.network },
    { label: 'amount', value: (m) => String(m.amount) }, { label: 'balance_after', value: (m) => String(m.after) }, { label: 'reference', value: (m) => m.reference },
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
