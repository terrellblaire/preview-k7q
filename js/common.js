// Shared helpers for the client site and the staff app.
// The page's language comes from /i18n/<lang>.js (window.AZI18N): its strings, plan names and link prefix (/ar, /ur...).
window.AZ = (() => {
  const I = window.AZI18N || { lang: 'en', locale: 'en-GB', prefix: '', ui: {}, catalog: {}, languages: [] };
  const $ = (s, root = document) => root.querySelector(s);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Western digits and the Gregorian calendar in every language, so amounts and dates match payment pages and bank statements.
  const intl = `${I.locale}-u-nu-latn-ca-gregory`;
  // In right-to-left pages a Latin currency sign such as US$ would be shown as $US: a left-to-right mark after it keeps it whole.
  const rtl = document.documentElement.dir === 'rtl';
  const money = (cents, cur = 'USD') => {
    // In Persian the browser would write "$ 35": amounts are written US$35, as in English.
    const s = new Intl.NumberFormat(I.locale === 'fa-IR' ? 'en-GB' : intl, { style: 'currency', currency: cur, minimumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);
    return rtl && /[A-Za-z]/.test(s) ? s + '\u200E' : s;
  };
  const fmtDate = (iso) => new Date(iso + 'T00:00:00Z').toLocaleDateString(intl, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  // Madinah time beside the visitor's own time. Madinah is UTC+3 all year; `same` when the visitor's clock shows the same.
  const MADINAH = 'Asia/Riyadh';
  const clockOf = (at, zone, opts = {}) => { try { return at.toLocaleTimeString(intl, { hour: 'numeric', minute: '2-digit', timeZone: zone, ...opts }); } catch { return ''; } };
  function twoTimes(at, withDay = false) {
    const day = (z) => { try { return at.toLocaleDateString('en-CA', { timeZone: z }); } catch { return ''; } };
    const madinah = clockOf(at, MADINAH, withDay ? { weekday: 'short' } : {});
    const local = clockOf(at, undefined, withDay || day(undefined) !== day(MADINAH) ? { weekday: 'short' } : {});
    return { madinah, local, same: at.getTimezoneOffset() === -180 };
  }
  // When a visit was made, e.g. "9:40 pm in Madinah · 1:40 pm your time".
  function visitTime(iso) {
    if (!iso) return '';
    const x = twoTimes(new Date(iso));
    return x.same ? t('time_madinah', { time: x.madinah }) : t('time_pair', { madinah: x.madinah, local: x.local });
  }
  // Every element with the class js-clock shows the time now in Madinah and for the visitor, updated each half minute.
  function tickClocks() {
    const els = document.querySelectorAll('.js-clock');
    if (!els.length) return;
    const x = twoTimes(new Date(), true);
    const text = x.same ? t('clock_same', { madinah: x.madinah }) : t('clock', { madinah: x.madinah, local: x.local });
    els.forEach((el) => { el.textContent = text; el.hidden = false; });
  }
  setInterval(tickClocks, 30000);
  // After this file has run (the text helpers below must exist first).
  setTimeout(() => (document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', tickClocks) : tickClocks()));

  // Text in the page's language. t: plain text. tn: with a count (one/other... as the language needs).
  // th: HTML: the text is escaped, `vars` are inserted as given (escape them first), and [[words]] becomes a link to `href`.
  const fill = (s, v = {}) => String(s).replace(/\{(\w+)\}/g, (m, k) => (v[k] !== undefined && v[k] !== null ? v[k] : m));
  const t = (key, v) => fill(I.ui[key] ?? key, v);
  const form = (key, n) => { let c = 'other'; try { c = new Intl.PluralRules(I.locale).select(n); } catch { /* old browser */ } return I.ui[`${key}_${c}`] ?? I.ui[`${key}_other`] ?? key; };
  const tn = (key, n, v) => fill(form(key, n), { n, ...v });
  function th(key, v = {}, href) {
    let h = fill(esc(I.ui[key] ?? key), v);
    if (href) h = h.replace(/\[\[(.+?)\]\]/g, (x, w) => `<a href="${esc(href)}">${w}</a>`);
    return h;
  }
  // A path on this site, in the page's language section: /b/x -> /ar/b/x.
  const here = (p) => (p && p.startsWith('/') && !p.startsWith('//') ? I.prefix + p : p);

  async function api(method, url, body) {
    const res = await fetch(url, {
      method, credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fetch', 'X-Lang': I.lang },
      body: body ? JSON.stringify(body) : undefined,
    });
    let data = {};
    try { data = await res.json(); } catch { /* empty */ }
    if (!res.ok) { const e = new Error(data.error || t('err_generic')); e.status = res.status; throw e; }
    return data;
  }

  function showMsg(el, text, kind) {
    el.hidden = !text;
    el.className = [...el.classList].filter((c) => c.startsWith('js-')).concat('msg', kind || '').join(' ').trim(); // keep js- hooks
    el.textContent = text || '';
  }

  const statusText = new Proxy({}, { get: (o, k) => (I.ui['status_' + String(k)] ?? k) });

  // Monthly plans: where this month sits in the plan, and whether it renews.
  function renewalHtml(b) {
    const r = b.renewal;
    if (!r) return '';
    const parts = [];
    const link = (x) => `<a href="${esc(here(x.link))}">${esc(x.ref)}</a>`;
    if (r.previous) parts.push(th('renew_continues', { ref: link(r.previous) }));
    if (r.next) parts.push(th('renew_next', { ref: link(r.next), status: esc(statusText[r.next.status]) }));
    if (b.cancelReason === 'refunded') parts.push(th('cancel_refunded'));
    else if (b.cancelReason === 'not_renewed') parts.push(th('cancel_not_renewed'));
    else if (b.cancelReason === 'renewal_stopped') parts.push(th('cancel_stopped'));
    else if (r.ended) parts.push(th('plan_ended'));
    else if (r.on) parts.push(th('renews_on', { date: esc(r.endsOn ? fmtDate(r.endsOn) : t('month_end')) }));
    else parts.push(th('renew_off', { date: esc(r.endsOn ? fmtDate(r.endsOn) : t('last_day')) }));
    const btn = r.ended ? '' : `<button type="button" class="btn ${r.on ? 'ghost' : 'teal'} sm js-renew" data-on="${r.on ? '0' : '1'}">${th(r.on ? 'stop_renewing' : 'renew_back_on')}</button>`;
    return `<div class="renewal mt"><b>${th('monthly_plan')}</b><p class="small">${parts.join(' ')}</p>${btn}<p class="msg js-renewmsg" hidden></p></div>`;
  }

  async function upload(url, fd) {
    const res = await fetch(url, { method: 'POST', body: fd, credentials: 'same-origin', headers: { 'X-Requested-With': 'fetch', 'X-Lang': I.lang } });
    let data = {};
    try { data = await res.json(); } catch { /* empty */ }
    if (!res.ok) throw new Error(data.error || t('err_send'));
    return data;
  }

  // The standard names, labels and sentences of the ways to pay (as first set up in src/db.js) in the language of the
  // page. Anything the owner wrote in their own words shows as written.
  const STANDARD = { 'Bank transfer': 'pm_bank', 'Western Union or MoneyGram': 'pm_wu', 'Transfer reference': 'pm_ref', 'Transfer number (MTCN / reference)': 'pm_mtcn',
    'Wise transfer number': 'pm_wise_ref', 'Transaction ID': 'cr_ref', Bank: 'pl_bank', 'Account name': 'pl_account', 'Send to': 'pl_send', 'Send to our account with Wise': 'pl_wise',
    'Please write your booking number in the transfer description, and make sure the full amount arrives (choose "sender pays all fees" if your bank asks).': 'pn_bank',
    'Pay the receiver the full amount shown.': 'pn_wu1', 'Then enter the transfer number (MTCN or reference number) below and upload the receipt.': 'pn_wu2',
    'Please write your booking number in the reference.': 'pn_wise' };
  const std = (s) => (Object.hasOwn(STANDARD, s) ? t(STANDARD[s]) : s);
  const svg = (d) => `<svg class="pico" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const PICO = { card: svg('<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 10h18M7 15h4"/>'), bank: svg('<path d="M4 9.5 12 5l8 4.5zM6 10v7M10 10v7M14 10v7M18 10v7M4 19h16"/>'),
    send: svg('<path d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4"/>'), share: svg('<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6M18 8v6M15 11h6"/>'),
    lock: svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'), clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'), tick: svg('<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.8 2.8L16 9.5"/>') };
  // A line to copy with one tap. `plain` is what is copied, when it differs from what is shown (an IBAN without spaces).
  const copyRow = (label, value, plain) => `<div class="cprow"><span>${esc(label)}</span><b><bdi>${esc(value)}</bdi></b><button type="button" class="btn ghost sm js-cp" data-cp="${esc(plain ?? value)}" aria-label="${th('copy_short')}: ${esc(label)}">${th('copy_short')}</button></div>`;
  // The owner's instructions: "Label: detail" lines get a Copy button, other lines are plain sentences.
  const howto = (text) => text.split(/\r?\n/).map((x) => x.trim()).filter(Boolean).map((line) => {
    const m = line.match(/^([^:：]{2,32})[:：]\s*(\S.{0,79})$/);
    if (!m) return `<p dir="auto">${esc(std(line))}</p>`;
    const value = m[2].replace(/\.$/, '');
    return copyRow(std(m[1].trim()), value, /^[A-Z]{2}\d{2}[A-Z0-9 ]{8,}$/.test(value) ? value.replace(/ /g, '') : value);
  }).join('');

  // "How to pay": card first (when online payment is set up), then each way to pay the owner switched on
  // (bank transfer, money transfer services...), and a link to let someone else pay. `base` is the booking's
  // API path, from the client's private link or from a "pay for someone" link; `after` re-renders with a fresh booking.
  function payHtml(b, share) {
    const due = b.dueCents;
    if (!due || b.status === 'cancelled') return '';
    const usd = b.dueUsdCents ? ` <span class="small">${th('about_usd', { price: esc(money(b.dueUsdCents, 'USD')) })}</span>` : '';
    const pending = (b.claims || []).filter((c) => c.status === 'pending');
    const last = (b.claims || [])[0];
    const amount = esc(money(due, b.currency));
    const card = b.payOnline ? `<details class="paym" open><summary>${PICO.card}<span>${th('card')}</span></summary>
        <p class="small">${th('card_fast', { cur: esc(b.currency) })}</p>
        <button type="button" class="btn gold js-pay">${th('pay_by_card', { price: amount })}</button>
        <p class="msg js-paymsg" hidden></p>
        <p class="small paysafe">${PICO.lock}<span>${th('card_safe')}</span></p>
        <p class="small mt"><b>${th('card_refused_title')}</b> ${th(share ? 'card_refused_share' : 'card_refused')}</p></details>` : '';
    // Tether: the exact amount, the network (the wrong one loses the money) and the wallet address, to copy or to scan.
    const tether = ({ network, address, usdt, qr, test }) => `${test ? `<p class="msg warn">${th('cr_test')}</p>` : ''}
        <p class="msg warn">${th('cr_warn', { net: `<b><bdi>${esc(network)}</bdi></b>` })}</p>
        <div class="howto">${copyRow(t('cr_amount'), `${usdt} USDT`, usdt)}${copyRow(t('cr_addr'), address)}<div class="cprow"><span>${th('cr_net')}</span><b><bdi>${esc(network)}</bdi></b></div></div>
        <div class="cryptoscan">${qr}<p class="small">${th('cr_scan')}</p></div>
        <p class="small">${th('cr_fee')}</p>`;
    const methods = (b.methods || []).map((m) => `<details class="paym"${!b.payOnline && b.methods.length === 1 ? ' open' : ''}><summary>${/bank/i.test(m.name) ? PICO.bank : PICO.send}<span>${esc(std(m.name))}</span></summary>
        ${m.crypto ? tether(m.crypto) : `${b.dueUsdCents ? `<p class="small">${ th('send_amount_usd', { price: `<b>${amount}</b>`, usd: esc(money(b.dueUsdCents, 'USD')), ref: `<b>${esc(b.ref)}</b>` })}</p>` : ''}
        <div class="howto">${copyRow(t('pay_amount'), money(due, b.currency), due % 100 ? (due / 100).toFixed(2) : String(due / 100))}${copyRow(t('pay_ref'), b.ref)}${howto(m.instructions)}</div>`}
        <form class="js-claim mt" data-method="${m.id}"${m.crypto ? ' data-crypto' : ''}>
          <p class="grouphead">${th('after_paid')}</p>
          <div class="grid2">
            <div><label for="ref-${m.id}">${esc(std(m.referenceLabel))}</label><input id="ref-${m.id}" name="reference" maxlength="${m.crypto ? 300 : 80}" autocomplete="off" dir="ltr"></div>
            <div><label for="payer-${m.id}">${th('payer_name')}</label><input id="payer-${m.id}" name="payerName" maxlength="80" autocomplete="name"></div>
          </div>
          ${m.crypto ? `<p class="small mt">${th('cr_id')}</p>` : ''}
          <span class="lbl mt">${th('receipt')} <span class="small">${th('receipt_hint')}</span></span>
          <label class="filepick"><span class="btn ghost sm">${th('receipt_pick')}</span><bdi class="small js-file"></bdi><input id="rec-${m.id}" name="receipt" type="file" accept="image/jpeg,image/png,image/webp,application/pdf"></label>
          <label class="mt" for="note-${m.id}">${th('note')} <span class="small">${th('optional')}</span></label>
          <input id="note-${m.id}" name="note" maxlength="500">
          <button class="btn teal mt">${th('i_paid')}</button>
          <p class="msg js-claimmsg" hidden></p>
        </form></details>`).join('');
    const status = pending.length
      ? `<div class="checking">${PICO.clock}<div><b>${th('checking_title')}</b><p>${th('claim_pending', { method: esc(std(pending[0].method)), date: esc(fmtDate(pending[0].createdAt.slice(0, 10))) })}</p></div></div>`
      : last?.status === 'rejected' ? `<p class="msg err">${last.reason ? th('claim_rejected_reason', { method: esc(std(last.method)), reason: esc(last.reason) }) : th('claim_rejected', { method: esc(std(last.method)) })}</p>` : '';
    const others = share ? `<details class="paym"><summary>${PICO.share}<span>${th('share_title')}</span></summary>
        <p class="small">${th('share_text')}</p>
        <button type="button" class="btn ghost sm js-share">${th('share_btn')}</button>
        <div class="js-sharebox" hidden><input class="mt js-sharelink" readonly dir="ltr" aria-label="${th('payment_link')}">
          <div class="btns"><a class="btn teal sm js-wa" target="_blank" rel="noopener">${th('wa_send')}</a><button type="button" class="btn ghost sm js-copy">${th('copy')}</button></div></div>
        <p class="msg js-sharemsg" hidden></p></details>` : '';
    const head = `<h3>${th('amount_due', { price: amount })}${usd}</h3>`;
    if (!card && !methods) return `<div class="card mt" id="pay">${head}${status}<p class="small">${th('contact_payment')}</p>${others}</div>`;
    const ways = `<div class="payms">${card}${methods}${others}</div>`;
    const trust = `<p class="small paytrust">${b.payee ? `${th('paid_to')} <b><bdi>${esc(b.payee.name)}</bdi></b> · ${th('pay_reg')} <bdi dir="ltr">${esc(b.payee.reg)}</bdi><br>` : ''}${th('pay_refunds', {}, here('/refunds'))}</p>`;
    // Details sent and being checked: that comes first, and the ways to pay fold away so nobody pays twice.
    return `<div class="card mt" id="pay">${head}
      ${pending.length ? `${status}<details class="payother"><summary>${th('other_way')}</summary>${ways}</details>` : `<p class="small">${th('choose_way')}</p>${status}${ways}`}${trust}</div>`;
  }

  function wirePay(root, b, base, after) {
    for (const c of root.querySelectorAll('.js-cp')) c.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(c.dataset.cp); } catch { window.prompt(t('copy_short'), c.dataset.cp); return; }
      c.textContent = t('copied');
      setTimeout(() => { c.textContent = t('copy_short'); }, 2500);
    });
    for (const f of root.querySelectorAll('.filepick input')) f.addEventListener('change', () => { f.parentElement.querySelector('.js-file').textContent = f.files[0]?.name || ''; });
    const pay = root.querySelector('.js-pay');
    if (pay) pay.addEventListener('click', async () => {
      pay.disabled = true;
      try { location.assign((await api('POST', base + '/checkout')).url); } catch (err) {
        showMsg(root.querySelector('.js-paymsg'), err.message, 'err');
        pay.disabled = false;
      }
    });
    for (const f of root.querySelectorAll('.js-claim')) f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = f.querySelector('button'), msg = f.querySelector('.js-claimmsg');
      const file = f.receipt.files[0];
      if (!f.reference.value.trim() && !file && !('crypto' in f.dataset)) return showMsg(msg, t('need_ref'), 'err');
      if (file && file.size > 10 * 1024 * 1024) return showMsg(msg, t('receipt_size'), 'err');
      const fd = new FormData();
      fd.append('methodId', f.dataset.method);
      for (const k of ['reference', 'payerName', 'note']) fd.append(k, f[k].value);
      if (file) fd.append('receipt', file);
      btn.disabled = true; btn.textContent = t('sending');
      try {
        after(await upload(base + '/claims', fd));
        root.querySelector('#pay')?.scrollIntoView({ block: 'start' });
      } catch (err) {
        showMsg(msg, err.message, 'err');
        btn.disabled = false; btn.textContent = t('i_paid');
      }
    });
    const share = root.querySelector('.js-share');
    if (share) share.addEventListener('click', async () => {
      share.disabled = true;
      try {
        const url = location.origin + here((await api('POST', base + '/pay-link')).payLink);
        const box = root.querySelector('.js-sharebox');
        box.hidden = false; share.hidden = true;
        root.querySelector('.js-sharelink').value = url;
        root.querySelector('.js-wa').href = 'https://wa.me/?text=' + encodeURIComponent(t('wa_text', { ref: b.ref, url }));
      } catch (err) {
        showMsg(root.querySelector('.js-sharemsg'), err.message, 'err');
        share.disabled = false;
      }
    });
    const copy = root.querySelector('.js-copy');
    if (copy) copy.addEventListener('click', async () => {
      const input = root.querySelector('.js-sharelink');
      try { await navigator.clipboard.writeText(input.value); } catch { input.select(); document.execCommand('copy'); }
      copy.textContent = t('copied');
    });
  }

  // Renders a client's view of their booking: progress, visits, latest updates with photos, certificate.
  function renderBooking(out, b) {
    const done = b.visits.filter((v) => v.status === 'done');
    const link = here(b.link);
    // While a booking is unpaid, the ways to pay come first: paying is what the client needs to do next.
    const unpaid = b.status === 'awaiting_payment';
    const next = b.status === 'active' ? b.visits.find((v) => v.status === 'scheduled') : null;
    const square = (v) => `<span class="${v.status === 'done' ? 'ok' : v === next ? 'next' : ''}" title="${esc(fmtDate(v.date))}">${esc(v.date.slice(8))}/${esc(v.date.slice(5, 7))}</span>`;
    const days = b.visits.length > 1 && b.visits.length <= 100 ? `<div class="days" dir="ltr">${b.visits.map(square).join('')}</div>
        ${done.length || next ? `<p class="daykey">${done.length ? `<span><i class="ok"></i>${th('bk_key_done')}</span>` : ''}${next ? `<span><i class="next"></i>${th('bk_next')}</span>` : ''}${next ? `<span><i></i>${th('bk_key_plan')}</span>` : ''}</p>` : ''}` : '';
    // A month of dates sits under the progress; a longer list goes further down, so the updates stay near the top.
    const short = b.visits.length <= 31;
    const update = (v) => `<li>${esc(fmtDate(v.date))}${v.doneAt ? `<em class="when">${esc(visitTime(v.doneAt))}</em>` : ''}<span dir="auto">${v.note ? esc(v.note) : th('visit_performed')}</span>
          ${v.photos.length ? `<div class="thumbs">${v.photos.map((u) => `<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="${th('photo_alt', { date: esc(fmtDate(v.date)) })}" loading="lazy"></a>`).join('')}</div>` : ''}</li>`;
    const updates = [...done].reverse();
    const sent = b.sent ? `<div class="card sent"><h3>${th('bk_sent')}</h3><div class="row"><span>${th('sum_for')}</span><b><bdi>${esc(b.forName)}</bdi></b></div>
          ${b.sent.relationship ? `<div class="row"><span>${esc(b.sent.relLabel)}</span><b>${esc(b.sent.relationship)}</b></div>` : ''}<div class="row"><span>${esc(b.sent.statusLabel)}</span><b>${esc(b.sent.status)}</b></div>
          <div class="row"><span>${th('chk_duas')}</span><b><bdi>${esc(b.sent.duas || t('chk_none'))}</bdi></b></div><p class="small">${th('bk_change', {}, here('/account#requests'))}</p></div>` : '';
    out.innerHTML = `${b.certificate ? `<div class="bkdone"><p>${th('bk_complete')}</p><div><a class="btn gold" href="${esc(here(b.certificate))}">${th('view_certificate')}</a><a class="btn ghost" href="${esc(here('/#plans'))}">${th('bk_again')}</a></div></div>` : ''}${unpaid ? payHtml(b, true) : ''}<div class="two bkview${unpaid ? ' mt' : ''}">
      <div class="card bk-top"><h3>${th('plan_for', { plan: esc(b.plan), name: `<bdi>${esc(b.forName)}</bdi>` })}</h3>
        <p class="small">${th('booking_line', { ref: `<bdi>${esc(b.ref)}</bdi>`, schedule: esc(b.schedule), status: `<span class="st bkst s-${esc(b.status)}">${esc(statusText[b.status])}</span>` })}</p>
        ${next ? `<p class="bk-next"><span>${th('bk_next')}</span><b>${esc(fmtDate(next.date))}</b></p>` : ''}${unpaid ? `<p class="bk-next"><b>${th('bk_after_pay')}</b></p>` : ''}
        <b>${th('progress', { done: b.delivered, total: b.totalVisits })}</b><div class="bar"><i class="js-bar"></i></div>${short ? days : ''}</div>
      <div class="bk-side"><div class="card"><h3>${th('latest')}</h3><p class="clock js-clock" hidden></p>${done.length ? `<ul class="log">${updates.slice(0, 3).map(update).join('')}</ul>${updates.length > 3 ? `<details class="earlier"><summary>${th('bk_earlier')} (${updates.length - 3})</summary><ul class="log">${updates.slice(3).map(update).join('')}</ul></details>` : ''}`
        : `<p class="small">${th('first_update')}</p>`}
        ${b.refundedCents ? `<p class="msg ok">${th('refunded_note', { price: esc(money(b.refundedCents, b.currency)) })}${b.cancelReason === 'refunded' ? ' ' + th('refunded_cancelled') : ''} ${th('refund_days')}</p>` : ''}</div>
        ${sent}</div>
      <div class="bk-more">${!short && days ? `<div class="card">${days}</div>` : ''}
        <div class="card"><h3>${th('each_visit_head')}</h3><ul>${b.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>${renewalHtml(b)}</div>
        <div class="card">${b.invoices?.length ? `<h3>${th('invoices_head')}</h3><ul class="invlist">${b.invoices.map((d) => `<li><a href="${esc(here(d.link))}" dir="ltr">${esc(d.number)}</a> · ${esc(fmtDate(d.date))} · <bdi>${esc(money(d.totalCents, d.currency))}</bdi>${d.kind === 'credit' ? ` (${th('credit_note')})` : ''}</li>`).join('')}</ul>` : ''}
        <p class="small privline">${th('private_page')} <button type="button" class="btn ghost sm js-copylink">${th('copy')}</button><br>${th('keep_private')}</p></div></div>
    </div>${unpaid ? '' : payHtml(b, true)}`;
    const cl = out.querySelector('.js-copylink');
    cl.addEventListener('click', async () => {
      const url = location.origin + link;
      try { await navigator.clipboard.writeText(url); cl.textContent = t('copied'); } catch { window.prompt(t('copy'), url); }
    });
    out.querySelector('.js-bar').style.width = (b.delivered / b.totalVisits) * 100 + '%';
    tickClocks();
    const renew = out.querySelector('.js-renew');
    if (renew) renew.addEventListener('click', async () => {
      const on = renew.dataset.on === '1';
      if (!on && !confirm(t('confirm_stop'))) return;
      renew.disabled = true;
      try {
        renderBooking(out, await api('POST', `/api/bookings/view/${encodeURIComponent(b.link.split('/').pop())}/renewal`, { on }));
      } catch (err) {
        showMsg(out.querySelector('.js-renewmsg'), err.message, 'err');
        renew.disabled = false;
      }
    });
    wirePay(out, b, `/api/bookings/view/${encodeURIComponent(b.link.split('/').pop())}`, (nb) => renderBooking(out, nb));
  }

  // On the English site, offer the visitor's own language once, if the site has it.
  function suggestLanguage() {
    if (I.lang !== 'en' || !document.querySelector('header')) return;
    try { if (localStorage.getItem('az_lang_seen')) return; } catch { return; }
    const want = (navigator.languages || [navigator.language || '']).map((l) => String(l).slice(0, 2).toLowerCase()).find((l) => l !== 'en');
    const hit = I.languages.find((l) => l.code === want);
    if (!hit) return;
    const bar = document.createElement('div');
    bar.className = 'langbar';
    bar.lang = hit.code;
    bar.innerHTML = `<a href="${esc(hit.prefix + location.pathname + location.hash)}">${esc(hit.suggest)}</a><button type="button" aria-label="Close">×</button>`;
    const done = () => { try { localStorage.setItem('az_lang_seen', '1'); } catch { /* ignore */ } bar.remove(); };
    bar.querySelector('a').addEventListener('click', done);
    bar.querySelector('button').addEventListener('click', done);
    document.body.prepend(bar);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', suggestLanguage); else suggestLanguage();

  // Phone menu (a checkbox, so it also opens without scripts): closes after a link is chosen or on Escape.
  function wireMenu() {
    const box = document.getElementById('navOpen');
    if (!box) return;
    document.getElementById('mainNav')?.addEventListener('click', (e) => { if (e.target.closest('a')) box.checked = false; });
    // The open menu lies over the page (site.css): a tap anywhere outside it closes it and does nothing else.
    document.addEventListener('click', (e) => {
      if (box.checked && box.offsetWidth && (!e.target.closest('header') || e.target.matches('header'))) { e.preventDefault(); e.stopPropagation(); box.checked = false; }
    }, true);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && box.checked) { box.checked = false; box.focus(); } });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wireMenu); else wireMenu();

  // Anonymous visit counts for the owner's Analysis section (src/traffic.js). No cookie and nothing that identifies the
  // visitor: the page only remembers, for this visit, where it came from (Google, WhatsApp, an ad...).
  const VISIT_KEY = 'az_visit';
  let visit = null;
  try { visit = JSON.parse(sessionStorage.getItem(VISIT_KEY) || 'null'); } catch { visit = null; }
  const beacon = (body) => fetch('/api/t', { method: 'POST', keepalive: true, credentials: 'omit',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fetch' }, body: JSON.stringify(body) }).then((r) => r.json()).catch(() => null);
  let counted = Promise.resolve();
  if (!location.pathname.startsWith('/staff')) {
    const entry = !visit, q = new URLSearchParams(location.search);
    let ref = '';
    try { ref = document.referrer ? new URL(document.referrer).hostname : ''; } catch { ref = ''; }
    counted = beacon({ path: location.pathname, entry, channel: visit?.channel, campaign: visit?.campaign, ref,
      utmSource: q.get('utm_source') || q.get('ref') || (q.get('gclid') ? 'google' : ''), utmMedium: q.get('utm_medium') || (q.get('gclid') ? 'cpc' : ''),
      utmCampaign: q.get('utm_campaign') || '' })
      .then((r) => {
        if (entry && r?.channel) {
          visit = { channel: r.channel, campaign: r.campaign };
          try { sessionStorage.setItem(VISIT_KEY, JSON.stringify(visit)); } catch { /* private mode */ }
        }
      });
  }
  const stepsSent = new Set();
  // How far a visitor gets in the booking form, counted once per page.
  function track(step) {
    if (stepsSent.has(step)) return;
    stepsSent.add(step);
    counted.then(() => beacon({ step, channel: visit?.channel, campaign: visit?.campaign }));
  }
  // Where this visit came from, and the visitor's time zone ("Europe/London") so emails can give their own time.
  const visitSource = () => {
    let timeZone = null;
    try { timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || null; } catch { /* old browser */ }
    return { source: visit?.channel || null, campaign: visit?.campaign || null, timeZone };
  };

  // Checks of a form's fields; what is missing is said under the field, in the language of the page.
  const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/, PHONE = /^\+[1-9]\d{7,14}$/; // as in src/bookings.js
  function fieldOk(el) {
    const val = el.value.trim();
    if (!el.checkValidity() || (el.required && !val)) return false;
    if (el.type === 'email' && val) return EMAIL.test(val);
    if (el.type === 'tel' && val) return PHONE.test(val.replace(/[\s()-]/g, ''));
    return true;
  }
  function fieldMsg(el, text) {
    const id = 'err-' + el.name, old = document.getElementById(id);
    if (!text && !old) return;
    old?.remove();
    for (const x of (el.form || document).querySelectorAll(`[name="${el.name}"]`)) {
      const ids = (x.getAttribute('aria-describedby') || '').split(' ').filter((d) => d && d !== id).concat(text ? id : []);
      if (ids.length) x.setAttribute('aria-describedby', ids.join(' ')); else x.removeAttribute('aria-describedby');
      if (text) x.setAttribute('aria-invalid', 'true'); else x.removeAttribute('aria-invalid');
    }
    if (!text) return;
    const p = document.createElement('p');
    p.className = 'fielderr'; p.id = id; p.textContent = text;
    (el.closest('.radio') || el).after(p);
  }

  // The certificate opened from a booking page or My account offers the way back there (kept for this tab only).
  try { if (/^(\/[a-z]{2})?\/(b\/[^/]+|account)$/.test(location.pathname)) sessionStorage.setItem('azBack', location.pathname); } catch { /* storage off */ }

  return { $, esc, money, fmtDate, visitTime, api, showMsg, fieldOk, fieldMsg, renderBooking, statusText, payHtml, wirePay, PICO, t, tn, th, here, I, track, visitSource };
})();
