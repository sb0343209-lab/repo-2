/* Shop owner: customer orders (header button between the sync circle and Settings) */
(function () {
  const SVG = (p, s) => '<svg xmlns="http://www.w3.org/2000/svg" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
  const STORE = '<path d="M3 9l1.5-5h15L21 9"/><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M5 12v8h14v-8"/><path d="M10 20v-5h4v5"/>';
  const X = '<path d="M18 6L6 18"/><path d="M6 6l12 12"/>';
  const el = (t, text, cls) => { const e = document.createElement(t); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
  const fab = el('button', '', 'icon-btn'), box = el('dialog');
  fab.type = 'button'; fab.id = 'orders-btn'; fab.setAttribute('aria-label', 'Customer orders'); fab.setAttribute('data-tip', 'Customer orders');
  fab.innerHTML = SVG(STORE, 22);
  fab.style.cssText = 'width:44px;height:44px;border-radius:50%;padding:0;margin:0;flex:none;display:inline-flex;align-items:center;justify-content:center;position:relative';
  box.style.cssText = 'width:min(92vw,440px);max-height:82vh;overflow:auto;border:0;border-radius:18px;padding:0;background:var(--card,Canvas);color:inherit;box-shadow:0 20px 60px rgba(0,0,0,.35)';
  document.body.append(box);
  const place = () => { const g = document.getElementById('settings-btn'); if (g && g.previousElementSibling !== fab) g.before(fab); };
  new MutationObserver(place).observe(document.getElementById('root'), { childList: true, subtree: true });
  place();
  const ago = v => { const m = Math.max(0, Math.round((Date.now() - Date.parse(v)) / 60000)); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; };
  const rs = n => 'Rs ' + Math.round(Number(n) || 0).toLocaleString('en-US');
  const BADGE = { pending: ['restock', 'Pending'], ready: ['ok', 'Ready'] };

  function frame(count) { // sticky header: title on the left, X on the right
    const head = el('div'), t = el('div'), h = el('h2', 'Customer orders'), sub = el('div', count == null ? '' : count + ' open', 'stock-meta'), x = el('button');
    head.style.cssText = 'position:sticky;top:0;z-index:1;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:14px 16px;background:var(--card,Canvas);border-bottom:1px solid var(--line,rgba(128,128,128,.25))';
    h.style.cssText = 'margin:0;font-size:18px'; t.append(h, sub);
    x.type = 'button'; x.setAttribute('aria-label', 'Close'); x.innerHTML = SVG(X, 20);
    x.style.cssText = 'margin-left:auto;width:36px;height:36px;border-radius:50%;border:0;background:transparent;color:inherit;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex:none';
    x.onclick = () => box.close();
    head.append(t, x);
    const body = el('div'); body.style.cssText = 'padding:14px 16px';
    box.replaceChildren(head, body);
    return body;
  }
  box.addEventListener('click', e => { if (e.target === box) box.close(); });

  async function show() {
    let body = frame(null);
    if (!box.open) box.showModal();
    const ks = window.__ks, me = ks && ks.userId() && String(ks.username || '');
    if (!me) return body.append(el('p', 'Please log in first.'));
    const r = await ks.from('kh_orders').select('*').ilike('store', me).neq('status', 'collected').order('created_at');
    if (r.error) return body.append(el('p', 'Could not load. Check internet and run upgrade.sql.'));
    body = frame(r.data.length);
    if (!r.data.length) return body.append(el('p', 'No open orders.', 'no-results'));
    r.data.forEach(o => {
      const c = el('div', '', 'stock-card mb-8'), st = BADGE[o.status] || ['fail', o.status];
      c.append(
        el('div', o.product + ' × ' + o.qty, 'stock-name'),
        el('div', (o.customer_name || 'Customer') + ' · ' + ago(o.created_at), 'stock-meta'),
        el('div', 'Total ' + rs(o.qty * o.price) + ' (' + rs(o.price) + ' each)', 'stock-meta'),
        el('span', st[1], 'stock-badge ' + st[0])
      );
      if (o.status === 'pending') {
        const b = el('button', 'Mark ready', 'add-btn');
        b.onclick = async () => { b.disabled = true; await ks.from('kh_orders').update({ status: 'ready' }).eq('id', o.id); show(); };
        c.append(b);
      }
      body.append(c);
    });
  }
  fab.onclick = show;
  setTimeout(() => window.__ks && window.__ks.publish && window.__ks.publish(), 6000); // shop ko store list mein dalna
})();
