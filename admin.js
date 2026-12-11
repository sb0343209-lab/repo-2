if (document.documentElement.dataset.page === 'admin') {
(function () {
  'use strict';
  const P = window.KHPortal;
  const $ = id => document.getElementById(id);
  const esc = P.esc;
  const up = s => String(s == null ? '' : s).toUpperCase();
  const money = n => 'Rs ' + Math.round(Number(n) || 0).toLocaleString('en-US');
  const PLAN = { monthly: 'Monthly', yearly: 'Yearly' };
  const METHOD = { jazzcash: 'JazzCash', easypaisa: 'EasyPaisa', bank: 'Bank transfer' };
  const dt = v => { const t = Date.parse(v); return isFinite(t) ? new Date(t).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''; };
  const dOnly = v => { const t = Date.parse(v); return isFinite(t) ? new Date(t).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'; };

  let sb = null, all = [], filter = 'all', timer = null, pass = ''; // password stays in memory only

  async function call(fn, args) {
    const r = await sb.rpc('admin_call', { p_pass: pass, p_fn: fn, p_args: args || {} });
    if (r.error) return r;
    if (r.data.error) return { error: { message: r.data.error } };
    return { data: r.data.data };
  }

  function askPassword() {
    return new Promise(done => {
      const g = document.createElement('div');
      g.className = 'kh-gate';
      g.innerHTML = '<div class="kh-gate-card"><h1>Admin password</h1><div class="field"><label>18-digit password</label><input id="ap" type="password" inputmode="numeric" maxlength="18" autocomplete="off"></div><div class="kh-gate-msg" id="am"></div><button class="add-btn" id="ago" type="button">Unlock</button></div>';
      document.body.appendChild(g);
      const i = g.querySelector('#ap'), b = g.querySelector('#ago'), m = g.querySelector('#am');
      const go = async () => {
        if (!/^\d{18}$/.test(i.value)) { m.textContent = 'Enter all 18 digits.'; return; }
        b.disabled = true; pass = i.value;
        const r = await call('check');
        b.disabled = false; i.value = '';
        if (r.error) { pass = ''; m.textContent = errText(r.error); return; }
        g.remove(); done();
      };
      b.onclick = go;
      i.onkeydown = e => { if (e.key === 'Enter') go(); };
      i.focus();
    });
  }

  function errText(e) {
    const m = String((e && (e.message || e.hint)) || '');
    if (/BAD_PASS/.test(m)) return 'Wrong password.';
    if (/LOCKED/.test(m)) return 'Too many wrong attempts. Try again in 15 minutes.';
    if (/NOT_ADMIN/.test(m)) return 'This account is not an admin.';
    if (/NOT_PENDING/.test(m)) return 'This payment has already been decided.';
    return m || 'Something went wrong. Please try again.';
  }

  function notAdmin() {
    document.body.innerHTML =
      '<div class="kh-gate"><div class="kh-gate-card">' +
      '<h1>Not an admin</h1>' +
      '<div class="kh-gate-sub">This account is not approved as admin. Set is_admin to true in its profile.</div>' +
      '<button class="add-btn" id="na-out" type="button">Logout</button></div></div>';
    document.getElementById('na-out').onclick = () => P.signOut();
  }

  async function loadAll() {
    const r = await call('payments');
    if (r.error) {
      if (/NOT_ADMIN/.test(r.error.message || '')) return notAdmin();
      P.toast(errText(r.error));
      return;
    }
    all = r.data || [];
    renderStats();
    renderPending();
    renderAll();
  }

  function renderStats() {
    const pend = all.filter(p => p.status === 'pending');
    const ok = all.filter(p => p.status === 'approved');
    $('s-pend').textContent = pend.length;
    $('s-ok').textContent = ok.length;
    $('s-rev').textContent = money(ok.reduce((a, p) => a + (Number(p.amount) || 0), 0));
  }

  function card(p) {
    const st = { pending: ['restock', 'Pending'], approved: ['ok', 'Approved'], rejected: ['fail', 'Rejected'] }[p.status] || ['fail', p.status];
    const planNow = p.user_plan && p.user_expires && Date.parse(p.user_expires) > Date.now()
      ? PLAN[p.user_plan] + ' · till ' + dOnly(p.user_expires)
      : 'No active plan';
    return '<div class="stock-card ' + (p.status === 'pending' ? 'restock' : p.status === 'approved' ? '' : 'fail') + ' mb-8">' +
      '<div class="stock-name">' + esc(up(p.username)) + ' · ' + money(p.amount) + ' · ' + (PLAN[p.plan] || p.plan) + '</div>' +
      '<div class="stock-meta">' + esc(METHOD[p.method] || p.method) + ' · TXN <span class="txn-code">' + esc(p.txn_id) + '</span> · ' + dt(p.created_at) + '</div>' +
      '<div class="stock-meta">Current plan: ' + esc(planNow) + '</div>' +
      '<div class="adm-actions">' +
        '<span class="stock-badge ' + st[0] + '">' + st[1] + '</span>' +
        (p.status === 'pending'
          ? '<button class="add-btn secondary act-btn" type="button" data-act="approve" data-id="' + p.id + '">Approve</button>' +
            '<button class="add-btn act-btn act-danger" type="button" data-act="reject" data-id="' + p.id + '">Reject</button>'
          : '') +
        '<button class="back-btn" type="button" data-act="copy" data-txn="' + esc(p.txn_id) + '">Copy TXN</button>' +
      '</div></div>';
  }

  function renderPending() {
    const list = all.filter(p => p.status === 'pending');
    $('v-pending').innerHTML = list.length
      ? list.map(card).join('')
      : '<div class="no-results">No pending payments.</div>';
  }

  function renderAll() {
    const names = [['all', 'All'], ['pending', 'Pending'], ['approved', 'Approved'], ['rejected', 'Rejected']];
    $('filters').innerHTML = names.map(([v, l]) => '<button type="button" class="chip-toggle' + (filter === v ? ' on' : '') + '" data-f="' + v + '">' + l + '</button>').join('');
    const list = all.filter(p => filter === 'all' || p.status === filter);
    $('all-list').innerHTML = list.length ? list.map(card).join('') : '<div class="no-results">Nothing in this filter.</div>';
  }

  async function decide(id, approve) {
    if (!window.confirm(approve
      ? 'Approve this payment? The plan will be activated for this user.'
      : 'Reject this payment?')) return;
    const r = await call(approve ? 'approve' : 'reject', { id: Number(id) });
    if (r.error) return P.toast(errText(r.error));
    P.toast(approve ? 'Approved. Plan activated.' : 'Rejected.');
    loadAll();
  }

  function onListClick(e) {
    const b = e.target.closest && e.target.closest('[data-act]'); if (!b) return;
    const a = b.getAttribute('data-act');
    if (a === 'approve') return decide(b.getAttribute('data-id'), true);
    if (a === 'reject') return decide(b.getAttribute('data-id'), false);
    if (a === 'copy') {
      const t = b.getAttribute('data-txn') || '';
      if (navigator.clipboard) navigator.clipboard.writeText(t).then(() => P.toast('TXN copied'), () => P.toast(t));
      else P.toast(t);
    }
  }

  const PRICE = { monthly: 'Rs 99', yearly: 'Rs 399' };
  const X_ICON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6L6 18"/><path d="M6 6l12 12"/></svg>';

  // Opens one account in a panel: plan buttons (no payment request needed) + the account's khata data (no user password needed)
  function openUser(u) {
    const dlg = document.createElement('dialog');
    dlg.style.cssText = 'width:min(94vw,560px);max-height:88vh;overflow:auto;border:0;border-radius:18px;padding:0;background:var(--card,Canvas);color:inherit;box-shadow:0 20px 60px rgba(0,0,0,.35)';
    const active = () => u.plan && u.plan_expires_at && Date.parse(u.plan_expires_at) > Date.now();
    dlg.innerHTML =
      '<div style="position:sticky;top:0;z-index:1;display:flex;align-items:center;gap:10px;padding:14px 16px;background:var(--card,Canvas);border-bottom:1px solid rgba(128,128,128,.25)">' +
        '<div><div class="adm-user" id="ou-name"></div><div class="stock-meta" id="ou-plan"></div></div>' +
        '<button type="button" id="ou-x" aria-label="Close" style="margin-left:auto;width:36px;height:36px;border-radius:50%;border:0;background:transparent;color:inherit;display:inline-flex;align-items:center;justify-content:center;cursor:pointer">' + X_ICON + '</button>' +
      '</div>' +
      '<div style="padding:14px 16px">' +
        '<div class="btn-row"><button class="add-btn secondary mb-0" type="button" data-set="monthly">Monthly · ' + PRICE.monthly + '</button><button class="add-btn blue mb-0" type="button" data-set="yearly">Yearly · ' + PRICE.yearly + '</button></div>' +
        '<button class="back-btn mt-10" type="button" data-set="none">Remove plan</button>' +
        '<div class="section-title mt-12">Account data</div><div id="ou-sum"></div><div id="ou-msg" class="stock-meta"></div>' +
      '</div>';
    document.body.appendChild(dlg);
    const q = id => dlg.querySelector('#' + id);
    const paint = () => { q('ou-name').textContent = up(u.username) + (u.shop_name ? ' · ' + u.shop_name : ''); q('ou-plan').textContent = active() ? (PLAN[u.plan] || u.plan) + ' · till ' + dOnly(u.plan_expires_at) : 'No active plan'; };
    paint();
    q('ou-x').onclick = () => dlg.close();
    dlg.addEventListener('close', () => dlg.remove());
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
    const area = document.createElement('textarea'), save = document.createElement('button');
    area.rows = 14; area.style.cssText = 'width:100%;font:12px ui-monospace,monospace;margin-top:10px'; area.setAttribute('aria-label', 'Account data (JSON)');
    save.type = 'button'; save.className = 'add-btn mt-10'; save.textContent = 'Save changes'; area.hidden = save.hidden = true;
    q('ou-msg').after(area, save);
    const sum = d => {
      const n = k => Array.isArray(d[k]) ? d[k].length : 0;
      const bal = (d.customers || []).reduce((a, c) => a + (c.entries || []).reduce((t, e) => t + (e.type === 'item' ? Number(e.total) || 0 : -(Number(e.amount) || 0)), 0), 0);
      const row = (l, v) => '<div class="stock-card mb-8"><div class="stock-meta">' + l + '</div><div class="stock-name">' + esc(v) + '</div></div>';
      q('ou-sum').innerHTML = '<div class="acc-grid">' + row('Shop', (d.shop && d.shop.name) || u.shop_name || '—') + row('Customers', n('customers')) + row('Inventory items', n('inventory')) + row('Total owed', money(bal)) + '</div>';
    };
    const data = async value => {
      const r = await sb.rpc('admin_data', { p_pass: pass, p_uid: u.user_id, p_data: value });
      const err = r.error || (r.data && r.data.error && { message: r.data.error });
      if (err) { P.toast(errText(err)); return; }
      if (!r.data.data) { q('ou-msg').textContent = 'No cloud data for this account yet.'; return; }
      q('ou-msg').textContent = 'Edit below if needed. A backup of the old data is saved on every change.';
      sum(r.data.data); area.value = JSON.stringify(r.data.data, null, 2); area.hidden = save.hidden = false;
      if (value) P.toast('Saved.');
    };
    save.onclick = () => {
      let v; try { v = JSON.parse(area.value); } catch (e) { return P.toast('Data format is wrong. Check commas and quotes.'); }
      if (window.confirm('Save changes to ' + up(u.username) + '?')) data(v);
    };
    dlg.querySelectorAll('[data-set]').forEach(b => {
      b.onclick = async () => {
        const plan = b.getAttribute('data-set');
        if (!window.confirm(up(u.username) + ': ' + (plan === 'none' ? 'remove the plan' : PLAN[plan] + ' plan') + '?')) return;
        const s = await call('plan', { uid: u.user_id, plan: plan });
        if (s.error) return P.toast(errText(s.error));
        const f = await call('find', { username: u.username });
        const nu = f.data && f.data[0]; if (nu) { u.plan = nu.plan; u.plan_expires_at = nu.plan_expires_at; paint(); }
        P.toast('Plan updated');
        if (users.length) loadUsers();
      };
    });
    dlg.showModal();
    data(null);
  }

  let users = [];
  async function loadUsers() {
    const r = await sb.rpc('admin_users', { p_pass: pass });
    const err = r.error || (r.data && r.data.error && { message: r.data.error });
    if (err) { $('us-list').innerHTML = '<div class="no-results">' + esc(errText(err) + ' (run fix.sql in Supabase)') + '</div>'; return; }
    users = r.data.data || []; renderUsers();
  }
  function renderUsers() {
    const f = ($('us-q').value || '').trim().toLowerCase();
    const list = users.filter(u => !f || String(u.username).toLowerCase().includes(f) || String(u.shop_name || '').toLowerCase().includes(f));
    $('us-list').innerHTML = list.map(u => {
      const on = u.plan && u.plan_expires_at && Date.parse(u.plan_expires_at) > Date.now();
      return '<div class="stock-card mb-8" data-uid="' + esc(u.user_id) + '" role="button" tabindex="0" style="cursor:pointer"><div class="stock-name">' + esc(up(u.username)) + (u.shop_name ? ' · ' + esc(u.shop_name) : '') + '</div>' +
        '<div class="stock-meta">' + esc(u.city || '') + (u.has_data ? ' · has data' : ' · no data') + '</div>' +
        '<span class="stock-badge ' + (on ? 'ok' : 'restock') + '">' + (on ? esc(PLAN[u.plan] || u.plan) + ' · till ' + dOnly(u.plan_expires_at) : 'Free') + '</span></div>';
    }).join('') || '<div class="no-results">No users.</div>';
  }

  // Find a user by username (same panel as the list)
  async function findUser() {
    const name = $('u-q').value.trim();
    if (!name) return P.toast('Enter a username.');
    const r = await call('find', { username: name });
    if (r.error) return P.toast(errText(r.error));
    const u = (r.data || [])[0];
    if (!u) { $('u-res').innerHTML = '<div class="no-results">Username not found.</div>'; return; }
    $('u-res').innerHTML = '';
    openUser(u);
  }

  function bind() {
    document.querySelectorAll('.tabs [data-tab]').forEach(b => b.onclick = () => {
      const v = b.getAttribute('data-tab');
      document.querySelectorAll('.tabs [data-tab]').forEach(x => x.classList.toggle('active', x === b));
      $('v-pending').hidden = v !== 'pending';
      $('v-all').hidden = v !== 'all';
      $('v-user').hidden = v !== 'user';
      $('v-users').hidden = v !== 'users';
      if (v === 'users') loadUsers();
    });
    $('filters').onclick = e => {
      const b = e.target.closest && e.target.closest('[data-f]'); if (!b) return;
      filter = b.getAttribute('data-f'); renderAll();
    };
    $('v-pending').onclick = onListClick;
    $('all-list').onclick = onListClick;
    $('u-go').onclick = findUser;
    $('us-q').addEventListener('input', renderUsers);
    $('us-list').onclick = e => { const c = e.target.closest('[data-uid]'); if (!c) return; const u = users.find(x => x.user_id === c.getAttribute('data-uid')); if (u) openUser(u); };
    $('us-list').onkeydown = e => { if (e.key === 'Enter') { const c = e.target.closest('[data-uid]'); if (c) c.click(); } };
    $('u-q').addEventListener('keydown', e => { if (e.key === 'Enter') findUser(); });
    $('a-refresh').onclick = () => loadAll();
    $('a-out').onclick = () => P.signOut();
    timer = setInterval(() => { if (!document.hidden) loadAll(); }, 60000);
  }

  async function boot() {
    try { sb = P.client(); }
    catch (e) { document.body.innerHTML = '<p class="boot-error">' + esc(e.message) + '</p>'; return; }
    const session = await P.requireLogin();
    const name = P.usernameOf(session);
    $('a-sub').textContent = up(name) + ' · Payments & plans';
    await askPassword();
    $('app').hidden = false;
    bind();
    await loadAll();
  }

  boot();
})();
}
