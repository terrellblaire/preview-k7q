// The Marketing System's screens. Plain JavaScript; every change goes through /api with the X-Requested-With header.
'use strict';

const $ = (s, r = document) => r.querySelector(s);
const main = $('#main');
// Fills the page, skipping empty parts (null, false) and flattening lists.
const show = (...kids) => {
  const before = show.title;
  main.replaceChildren(...kids.flat(Infinity).filter((k) => k != null && k !== false));
  const title = $('h1', main)?.textContent;
  if (!title) return;
  show.title = title;
  // On a phone the screens are long: a new screen starts at its top, and an item picked in a list opens at its text.
  if (onPhone() && before !== title) window.scrollTo(0, 0);
  else if (onPhone() && show.toEditor) $('.split > :last-child', main)?.scrollIntoView({ block: 'start' });
  show.toEditor = false;
};
const onPhone = () => matchMedia('(max-width: 860px)').matches;
main.addEventListener('click', (e) => { if (e.target.closest('.split .list > button')) show.toEditor = true; }, true);
let me = null;
let staffUrl = null; // the Staff App on the website, for the button beside the login name
const isManager = () => me && me.role === 'manager';
const LANG_NAMES = { en: 'English', ar: 'العربية', ur: 'اردو', fa: 'فارسی', hi: 'हिन्दी', id: 'Indonesia', tr: 'Türkçe', ms: 'Melayu', fr: 'Français', ru: 'Русский', de: 'Deutsch' };
const RTL = new Set(['ar', 'ur', 'fa']);
const PLAN_NAMES = { active: 'Clients with a plan running', ended: 'Past clients (plan ended)', none: 'Clients with no plan yet', signup: 'Sign-ups from the website' };
const STATUS = {
  draft: ['Draft', ''], approved: ['Approved', 'ok'], scheduled: ['Scheduled', 'warn'], testing: ['Testing subject lines', 'warn'], sending: ['Sending', 'warn'],
  sent: ['Sent', 'ok'], cancelled: ['Stopped', 'bad'], active: ['Receiving news', 'ok'], pending: ['Waiting to confirm', 'warn'], unsubscribed: ['Stopped the news', 'bad'], removed: ['Removed by the site', ''],
};

// h('div', {class: 'x', onclick: fn}, child, 'text', ...)
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = Boolean(v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : String(kid));
  return el;
}
const chip = (status) => { const [t, c] = STATUS[status] || [status, '']; return h('span', { class: 'chip ' + c }, t); };
const num = (n) => (n == null ? '–' : Number(n).toLocaleString('en'));
const usd = (cents) => (cents == null ? '–' : '$' + Math.round(cents / 100).toLocaleString('en'));
const when = (sql) => (sql ? new Date(sql.replace(' ', 'T') + 'Z').toLocaleString(window.UILang?.locale || 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '–');
const field = (label, input, help) => h('label', { class: 'f' }, h('span', null, label, help ? h('small', null, ' · ' + help) : null), input);

// What the website sells now, beside the words being written, so nobody quotes an old price or promises something else.
async function packageCard() {
  const p = (await api('GET', '/package').catch(() => ({}))).package;
  const usd = (c) => 'US$' + (c % 100 ? (c / 100).toFixed(2) : c / 100);
  if (!p) return h('p', { class: 'note' }, 'The package and its prices will show here once the website has been reached through the Link.');
  const m = p.month;
  return h('details', { class: 'card', id: 'packageCard' },
    h('summary', null, h('b', null, 'The package now: '), `group ${usd(p.group.priceCents)} a visit, individual ${usd(p.individual.priceCents)} a visit`),
    h('div', { class: 'two' },
      h('div', null, h('p', null, h('b', null, 'Group visit: '), `${usd(p.group.priceCents)} a visit, from ${p.group.minVisits} visits.`),
        h('p', null, h('b', null, 'Individual visit: '), `${usd(p.individual.priceCents)} a visit, one visit or more. At most ${p.individual.perDay} a day.`),
        m.visits ? h('p', null, h('b', null, `A month (${m.visits} visits): `), `${m.discountPct}% off. Group ${usd(m.groupCents)}, individual ${usd(m.individualCents)}.`) : null),
      h('div', null, h('b', null, 'Every visit includes'), h('ul', null, p.includes.map((x) => h('li', null, x))))),
    h('p', { class: 'note' }, 'From the website, updated by itself. When you write a price, give the price of one visit first, and the smallest booking if it is for a group. If a price changes later, change the words too. Prices are changed in the Staff App.'));
}
function toast(text, bad = false) {
  const t = $('#toast');
  t.textContent = text;
  t.className = 'toast show' + (bad ? ' bad' : '');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { t.className = 'toast'; }, bad ? 6000 : 3000);
}

async function api(method, url, body) {
  const res = await fetch('/api' + url, {
    method, credentials: 'same-origin',
    headers: { 'X-Requested-With': 'fetch', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && url !== '/login') { showLogin(); throw new Error(data.error || 'Please sign in.'); }
  if (!res.ok) throw new Error(data.error || 'Something went wrong.');
  return data;
}
// Runs an action from a button and shows its error, if any.
const act = (fn) => async (e) => {
  const b = e?.currentTarget;
  if (b) b.disabled = true;
  try { await fn(e); } catch (err) { toast(err.message, true); } finally { if (b) b.disabled = false; }
};

// ---------- phones: the menu button, and tables read as cards ----------
function menu(open) {
  $('.top').classList.toggle('open', open);
  $('#menuBtn').setAttribute('aria-expanded', String(open));
}
$('#menuBtn').addEventListener('click', () => menu(!$('.top').classList.contains('open')));
// A tap outside closes the menu and does nothing else; so does the Escape key.
document.addEventListener('click', (e) => {
  const bar = $('.top'); // the dimmed page behind the menu is drawn by the bar itself, so a tap there lands on the bar
  if (!bar.classList.contains('open') || !onPhone() || (e.target !== bar && bar.contains(e.target))) return;
  e.preventDefault(); e.stopPropagation(); menu(false);
}, true);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('.top').classList.contains('open')) { menu(false); $('#menuBtn').focus(); } });
// Each cell carries its column's name, so on a phone a row can be shown as a card of names and values (admin.css, "Phones").
function labelTables() {
  for (const t of main.querySelectorAll('table')) {
    const heads = [...t.querySelectorAll('thead th')].map((x) => x.textContent.trim());
    if (!heads.length) { if ((t.rows[0]?.cells.length || 0) > 2) t.classList.add('lines'); continue; }
    t.classList.add('stack');
    for (const tr of t.tBodies[0]?.rows || []) {
      [...tr.cells].forEach((td, i) => {
        if (heads[i]) td.dataset.l = heads[i];
        td.classList.toggle('blank', !td.textContent.trim() && !td.querySelector('input,select,button,img'));
      });
    }
  }
}
new MutationObserver(labelTables).observe(main, { childList: true, subtree: true });

// ---------- login ----------
function showLogin() {
  me = null;
  menu(false);
  $('#nav').hidden = true;
  $('#who').replaceChildren();
  $('#banner').hidden = true;
  const err = h('p', { class: 'err', role: 'alert' });
  const form = h('form', { class: 'card login' },
    h('h1', null, 'Sign in'), h('p', { class: 'note' }, 'The Marketing System has its own logins, separate from the Staff App.'),
    field('Email', h('input', { type: 'email', name: 'email', required: true, autocomplete: 'username' })),
    field('Password', h('input', { type: 'password', name: 'password', required: true, autocomplete: 'current-password' })),
    err, h('button', { class: 'btn', type: 'submit' }, 'Sign in'));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const r = await api('POST', '/login', { email: form.email.value, password: form.password.value });
      if (r.needCode) return askCode(r.ticket);
      me = r.user; staffUrl = r.staffUrl;
      start();
    } catch (x) { err.textContent = x.message; }
  });
  show(form);
}
// The second step when sign-in codes are on: the 6-digit code from the phone app, or a recovery code.
function askCode(ticket) {
  const err = h('p', { class: 'err', role: 'alert' });
  const code = h('input', { type: 'text', name: 'code', required: true, inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 9, class: 'codeinput' });
  const form = h('form', { class: 'card login' },
    h('h1', null, 'Sign-in code'), h('p', { class: 'note' }, 'Open the authenticator app on your phone and type the 6-digit code for “Al-Ziyarah Marketing”.'),
    field('Code', code, 'or one of your recovery codes, like ab12-cd34'),
    err, h('button', { class: 'btn', type: 'submit' }, 'Sign in'),
    h('p', null, h('button', { type: 'button', class: 'btn light small', onclick: showLogin }, 'Back')));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await fetch('/api/login/code', { method: 'POST', credentials: 'same-origin', headers: { 'X-Requested-With': 'fetch', 'Content-Type': 'application/json' }, body: JSON.stringify({ ticket, code: code.value }) });
    const r = await res.json().catch(() => ({}));
    if (res.ok) { me = r.user; staffUrl = r.staffUrl; return start(); }
    if (r.again) { showLogin(); return toast(r.error, true); }
    err.textContent = r.error || 'Something went wrong.'; code.value = ''; code.focus();
  });
  show(form);
  code.focus();
}

// ---------- frame ----------
const TAB_FN = { overview, audience, messages: messagesTab, series: seriesTab, campaigns: campaignsTab, ads: adsTab, content: contentTab, partners: partnersTab, pages: pagesTab, letters: lettersTab, invitations: invitationsTab, reviews: reviewsTab, settings };
function go(tab) {
  if (!TAB_FN[tab]) tab = 'overview';
  if (location.hash !== '#' + tab) history.replaceState(null, '', '#' + tab);
  for (const b of document.querySelectorAll('#nav button')) {
    if (b.dataset.tab === tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  }
  show(h('p', { class: 'note' }, 'Loading…'));
  TAB_FN[tab]().catch((e) => show(h('p', { class: 'err' }, e.message)));
}
function start() {
  $('#nav').hidden = false;
  $('#who').replaceChildren(...[staffUrl ? h('a', { href: staffUrl, target: '_blank', rel: 'noopener', 'aria-label': 'Staff App (opens in a new tab)' }, 'Staff App ↗') : null,
    h('span', null, `${me.name} · ${me.role === 'manager' ? 'Marketing Manager' : 'Reviewer'}`),
    h('button', { type: 'button', onclick: act(async () => { await api('POST', '/logout'); showLogin(); }) }, 'Sign out')].filter(Boolean));
  go(location.hash.slice(1));
}
for (const b of document.querySelectorAll('#nav button')) b.addEventListener('click', () => { menu(false); go(b.dataset.tab); });

async function banner() {
  const o = await api('GET', '/overview');
  const b = $('#banner');
  b.hidden = !o.paused;
  if (o.paused) {
    b.replaceChildren(h('span', null, 'Sending is paused. ' + (o.pauseReason || '')),
      isManager() ? h('button', { class: 'btn', onclick: act(async () => { await api('POST', '/resume'); toast('Sending is on again.'); go('overview'); }) }, 'Switch sending back on') : null);
  }
  return o;
}

// ---------- Overview ----------
async function overview() {
  const o = await banner();
  const tile = (n, label) => h('div', { class: 'tile' }, h('b', null, n), h('span', null, label));
  const sync = o.lastSync;
  show(
    h('h1', null, 'Overview'),
    h('p', { class: 'lead' }, 'The main objective: keep gaining clients and grow the client base. Campaign figures (emails, clicks) are counted here; visits, bookings, new clients and money are counted by the site’s Analysis Section and brought here through the Link.'),
    h('div', { class: 'tiles' },
      tile(num(o.audience.active), 'people receiving news'),
      tile('+' + num(o.week.joined), 'joined this week'),
      tile(num(o.week.unsubscribed), 'stopped the news this week'),
      tile(num(o.week.sent), 'emails sent this week'),
      tile(num(o.week.clicked), 'clicks this week'),
      tile(num(o.week.waitingToConfirm), 'sign-ups waiting to confirm'),
      o.week.bounced ? tile(num(o.week.bounced), 'to addresses that do not exist') : null,
      o.week.complained ? tile(num(o.week.complained), 'marked as spam') : null),
    h('div', { class: 'grid' },
      h('section', { class: 'card' }, h('h2', null, 'Campaigns of the last 90 days, as the site counts them'),
        h('div', { class: 'figs' },
          h('div', null, h('b', null, num(o.campaigns90.count)), h('span', null, 'campaigns')),
          h('div', null, h('b', null, num(o.campaigns90.visits)), h('span', null, 'visits to the site')),
          h('div', null, h('b', null, num(o.campaigns90.bookings)), h('span', null, 'bookings')),
          h('div', null, h('b', null, num(o.campaigns90.newClients)), h('span', null, 'new paying clients')),
          h('div', null, h('b', null, usd(o.campaigns90.revenueUsdCents)), h('span', null, 'paid'))),
        h('p', { class: 'note' }, 'The full judgement (what each channel is worth, retention, targets) stays in the site’s Analysis Section, under Marketing results.')),
      h('section', { class: 'card' }, h('h2', null, 'Running or scheduled'),
        o.running.length ? h('table', null, h('tbody', null, o.running.map((c) => h('tr', null, h('td', null, c.name), h('td', null, chip(c.status)), h('td', null, when(c.send_at))))))
          : h('p', { class: 'note' }, 'No campaign is running or scheduled.')),
      h('section', { class: 'card' }, h('h2', null, 'The site and sending'),
        h('p', null, o.linkConfigured
          ? (sync ? (sync.ok ? h('span', { class: 'chip ok' }, 'Link working') : h('span', { class: 'chip bad' }, 'Site not reached')) : h('span', { class: 'chip warn' }, 'Not synced yet'))
          : h('span', { class: 'chip bad' }, 'Link not set up'), ' ',
          sync ? `Last try: ${when(sync.at)}` : '', sync && !sync.ok ? h('div', { class: 'err' }, sync.error) : null),
        h('p', null, o.sending === 'smtp' ? h('span', { class: 'chip ok' }, 'Emails are sent') : h('span', { class: 'chip warn' }, 'Test mode: emails are kept, not sent'),
          ` · at most ${o.weeklyCap} news emails per person a week · only 9:00–21:00 where each person lives`),
        isManager() ? h('div', { class: 'row' },
          h('button', { class: 'btn light', onclick: act(async () => { const r = await api('POST', '/sync'); toast(r.ok ? 'Synced with the site.' : r.error, !r.ok); go('overview'); }) }, 'Sync with the site now'),
          o.paused ? null : h('button', { class: 'btn danger', onclick: act(async () => {
            if (!confirm('Pause all sending? Nothing will be sent until you switch it back on.')) return;
            await api('POST', '/pause', { reason: 'Paused by the manager.' }); toast('Sending is paused.'); go('overview');
          }) }, 'Pause all sending')) : null)),
    h('section', { class: 'card' }, h('h2', null, 'To look at'),
      o.alerts.length ? h('table', null, h('tbody', null, o.alerts.map((a) => h('tr', null, h('td', null, when(a.at)), h('td', null, a.text),
        h('td', { class: 'num' }, h('button', { class: 'btn light', onclick: act(async () => { await api('POST', `/alerts/${a.id}/seen`); go('overview'); }) }, 'Seen'))))))
        : h('p', { class: 'note' }, 'Nothing needs your attention.')),
    o.summaryText ? h('section', { class: 'card' }, h('h2', null, 'Last weekly summary (' + when(o.lastSummary) + ')'), h('pre', { class: 'summary' }, o.summaryText)) : null,
  );
}

// ---------- Audience ----------
async function audience(state = { status: 'active', q: '', page: 0 }) {
  await banner();
  if (!isManager()) { show(h('h1', null, 'Audience'), h('p', { class: 'note' }, 'Only the Marketing Manager sees the list of people.')); return; }
  const qs = new URLSearchParams({ status: state.status, q: state.q, page: state.page });
  const d = await api('GET', '/contacts?' + qs);
  const c = d.counts;
  const small = (title, rows, name = (k) => k || '–') => h('section', { class: 'card' }, h('h3', null, title),
    h('table', null, h('tbody', null, rows.map((r) => h('tr', null, h('td', null, name(r.k)), h('td', { class: 'num' }, num(r.n)))))));
  const search = h('input', { type: 'text', value: state.q, placeholder: 'Search by email or name' });
  const status = h('select', null, ['active', 'pending', 'unsubscribed', 'removed', ''].map((s) => h('option', { value: s, selected: s === state.status }, s ? STATUS[s][0] : 'Everyone')));
  const reload = (p = 0) => audience({ status: status.value, q: search.value.trim(), page: p });
  search.addEventListener('keydown', (e) => { if (e.key === 'Enter') reload(); });
  status.addEventListener('change', () => reload());
  const pages = Math.ceil(d.total / 50);
  show(
    h('h1', null, 'Audience'),
    h('p', { class: 'lead' }, 'Clients come from the site through the Link, only those who said yes to news, with their name, email, language, country and plan status. Sign-ups come from the news form on the website and receive news only after they confirm by email. Nothing else about anyone is kept here.'),
    h('div', { class: 'tiles' },
      ...['active', 'pending', 'unsubscribed', 'removed'].map((s) => h('div', { class: 'tile' }, h('b', null, num((c.byStatus.find((x) => x.k === s) || {}).n || 0)), h('span', null, STATUS[s][0]))),
      h('div', { class: 'tile' }, h('b', null, num(c.suppressed.reduce((t, x) => t + x.n, 0))), h('span', null, 'Bounced or marked as spam (never sent to again)'))),
    h('div', { class: 'grid' },
      small('Receiving news, by language', c.byLanguage, (k) => LANG_NAMES[k] || k),
      small('By plan', c.byPlan, (k) => PLAN_NAMES[k] || k),
      small('By country (top 20)', c.byCountry)),
    h('section', { class: 'card' },
      h('div', { class: 'row filter' }, h('div', { style: null }, status), h('div', { class: 'spacer' }, search), h('button', { class: 'btn light', onclick: () => reload() }, 'Search')),
      h('div', { class: 'scroll' }, h('table', { class: 'people' },
        h('thead', null, h('tr', null, ['Email', 'Name', 'Language', 'Country', 'From', 'Plan', 'Status', 'Since'].map((t) => h('th', null, t)))),
        h('tbody', null, d.rows.map((r) => h('tr', null, h('td', null, r.email), h('td', null, r.name || ''), h('td', null, LANG_NAMES[r.language] || r.language), h('td', null, r.country || ''),
          h('td', null, r.source === 'client' ? 'Site client' : 'Sign-up'), h('td', null, r.source === 'client' ? (r.planStatus === 'ended' ? `Ended ${r.endedMonth || ''}` : r.planStatus) : ''),
          h('td', null, chip(r.status)), h('td', null, when(r.createdAt))))))),
      h('div', { class: 'row', style: null }, h('span', { class: 'note' }, `${num(d.total)} people`), h('span', { class: 'spacer' }),
        state.page > 0 ? h('button', { class: 'btn light', onclick: () => reload(state.page - 1) }, 'Previous') : null,
        state.page + 1 < pages ? h('button', { class: 'btn light', onclick: () => reload(state.page + 1) }, 'Next') : null)),
  );
}

// ---------- Messages ----------
async function messagesTab(selectedId) {
  await banner();
  const d = await api('GET', '/messages');
  let current = d.messages.find((m) => m.id === selectedId) || (selectedId === 'new' ? null : d.messages[0]) || null;
  const listBox = h('div', { class: 'list' },
    h('button', { type: 'button', onclick: () => messagesTab('new'), 'aria-current': String(!current) }, h('b', null, '+ New message'), h('span', { class: 'note' }, 'Write it in English first')),
    d.messages.map((m) => h('button', { type: 'button', 'aria-current': String(current && current.id === m.id), onclick: () => messagesTab(m.id) },
      h('b', null, m.name), chip(m.status), ' ', h('span', { class: 'note' }, `${Object.keys(m.texts).length} language${Object.keys(m.texts).length === 1 ? '' : 's'}`))));
  show(h('h1', null, 'Messages'),
    h('p', { class: 'lead' }, 'What is written to people. Nothing reaches anyone until the Marketing Manager approves the message, once. A message marked as religious must have its wording checked first (by the Reviewer or the Manager). Changing an approved message makes it a draft again.'),
    await packageCard(),
    h('div', { class: 'split' }, listBox, editor(current, d.languages)));
}

function editor(m, languages) {
  const texts = JSON.parse(JSON.stringify(m ? m.texts : {}));
  let lang = 'en';
  const name = h('input', { type: 'text', value: m ? m.name : '', maxlength: 100, placeholder: 'For example: Ramadan 1448 invitation' });
  const religious = h('input', { type: 'checkbox', checked: m ? m.religious : true });
  const subject = h('input', { type: 'text', maxlength: 150 }), subjectB = h('input', { type: 'text', maxlength: 150 });
  const body = h('textarea', { maxlength: 8000 }), button = h('input', { type: 'text', maxlength: 60 });
  const langBar = h('div', { class: 'langs', role: 'tablist' });
  const keep = () => { texts[lang] = { subject: subject.value, subjectB: subjectB.value, body: body.value, button: button.value }; };
  const show = () => {
    const t = texts[lang] || {};
    subject.value = t.subject || ''; subjectB.value = t.subjectB || ''; body.value = t.body || ''; button.value = t.button || '';
    for (const el of [subject, subjectB, body, button]) { el.dir = RTL.has(lang) ? 'rtl' : 'ltr'; el.lang = lang; }
    langBar.replaceChildren(...languages.map((l) => h('button', { type: 'button', class: texts[l] && texts[l].subject ? 'has' : '', 'aria-current': String(l === lang),
      onclick: () => { keep(); lang = l; show(); } }, LANG_NAMES[l] + (texts[l] && texts[l].subject ? ' ✓' : ''))));
  };
  show();
  const save = act(async () => {
    keep();
    const r = await api('POST', '/messages', { id: m && m.id, name: name.value, religious: religious.checked, texts });
    toast(m && m.status === 'approved' ? 'Saved. It is a draft again and needs approval.' : 'Saved.');
    messagesTab(r.message.id);
  });
  const previewLang = h('select', null, languages.filter((l) => m && m.texts[l]).map((l) => h('option', { value: l }, LANG_NAMES[l])));
  const frame = m ? h('iframe', { class: 'preview', title: 'Preview of the email', sandbox: '', src: `/api/messages/${m.id}/preview?lang=en` }) : null;
  previewLang.addEventListener('change', () => { frame.src = `/api/messages/${m.id}/preview?lang=${previewLang.value}`; });
  const used = m ? [...m.usedBy.campaigns.map((c) => 'campaign “' + c.name + '”'), ...m.usedBy.series.map((s) => 'series ' + s)] : [];
  return h('div', null,
    h('section', { class: 'card' },
      m ? h('div', { class: 'row' }, chip(m.status),
        m.checked ? h('span', { class: 'note' }, `Wording checked by ${m.checked.by}, ${when(m.checked.at)}`) : m.religious ? h('span', { class: 'note' }, 'Wording not checked yet') : null,
        m.approved ? h('span', { class: 'note' }, `· approved by ${m.approved.by}, ${when(m.approved.at)}`) : null) : null,
      used.length ? h('p', { class: 'note' }, 'Used by: ' + used.join(', ')) : null,
      field('Name (only you see it)', name),
      h('label', { class: 'checks' }, religious, ' This message speaks of religious matters (its wording must be checked before approval)'),
      h('p', null),
      langBar,
      h('div', { class: 'rtlbox' },
        field('Subject line', subject),
        field('Second subject line', subjectB, 'optional: a campaign can try both and send the one clicked more'),
        field('Text', body, 'a blank line starts a new paragraph. {name} = first name, {code} and {percent} = the campaign’s discount, a paragraph that is only {link} = the button'),
        field('Button label', button, 'optional: “Visit our website” is used if empty')),
      h('p', { class: 'note' }, 'A language left empty receives the English text. “Assalamu alaikum” with the person’s name, the footer and the link to stop the news are added by themselves.'),
      h('div', { class: 'row' },
        h('button', { class: 'btn', onclick: save }, 'Save'),
        m && m.status !== 'approved' ? h('button', { class: 'btn light', onclick: act(async () => { await api('POST', `/messages/${m.id}/check`); toast('Wording marked as checked.'); messagesTab(m.id); }) }, 'Wording checked') : null,
        m && m.status !== 'approved' && isManager() ? h('button', { class: 'btn light', onclick: act(async () => {
          if (!confirm('Approve this message? It can then be sent to people by campaigns and automatic series.')) return;
          await api('POST', `/messages/${m.id}/approve`); toast('Approved.'); messagesTab(m.id);
        }) }, 'Approve') : null)),
    m ? h('section', { class: 'card' }, h('div', { class: 'row' }, h('h2', null, 'Preview'), h('span', { class: 'spacer' }), previewLang,
      h('button', { class: 'btn light', onclick: act(async () => {
        const r = await api('POST', `/messages/${m.id}/test`, { lang: previewLang.value || 'en' });
        toast(`Test email sent to ${r.to}. Look at it on your phone too.`);
      }) }, 'Send me a test')), frame,
      h('p', { class: 'note' }, 'Shown as a person named Aminah would receive it. The discount code appears as CODE until a campaign gives it one. “Send me a test” sends this language to your own email, with “[Test]” before the subject and your first name; saved changes only. It goes to nobody else and does not count in the figures.')) : null);
}

// ---------- Automatic series ----------
async function seriesTab() {
  await banner();
  const [s, msgs] = await Promise.all([api('GET', '/series'), api('GET', '/messages')]);
  const approved = msgs.messages.filter((m) => m.status === 'approved');
  const rows = s.series.map((x) => {
    const days = h('input', { type: 'number', min: 0, max: 730, value: x.days, style: null });
    const msg = h('select', null, h('option', { value: '' }, '— choose an approved message —'),
      approved.map((m) => h('option', { value: m.id, selected: x.message && x.message.id === m.id }, m.name)),
      x.message && x.message.status !== 'approved' ? h('option', { value: x.message.id, selected: true }, x.message.name + ' (not approved)') : null);
    const on = h('input', { type: 'checkbox', checked: x.enabled });
    const saveBtn = h('button', { class: 'btn light', disabled: !isManager(), onclick: act(async () => {
      await api('PUT', '/series/' + x.key, { enabled: on.checked, days: Number(days.value), messageId: msg.value ? Number(msg.value) : null });
      toast('Saved.'); seriesTab();
    }) }, 'Save');
    return h('tr', null,
      h('td', null, h('b', null, x.name), h('div', { class: 'note' }, x.help), x.occasionDate ? h('div', { class: 'note' }, `Next: ${x.occasionDate} · would send on ${x.sendsOn}`) : null),
      h('td', null, days), h('td', null, msg), h('td', null, h('label', { class: 'checks' }, on, ' On')),
      h('td', { class: 'num' }, num(x.sent)), h('td', { class: 'num' }, num(x.clicked)), h('td', null, saveBtn));
  });
  show(h('h1', null, 'Automatic series'),
    h('p', { class: 'lead' }, 'Messages that go by themselves at the right moment, once you switch each one on with an approved message. The same safety rules apply: only to people receiving news, never more than the weekly limit, never at night where they live. A series switched on later does not write to people who joined more than 30 days ago.'),
    h('section', { class: 'card scroll' }, h('table', null,
      h('thead', null, h('tr', null, h('th', null, 'Series'), h('th', null, 'Days'), h('th', null, 'Message'), h('th', null, 'Switched on'), h('th', { class: 'num' }, 'Sent'), h('th', { class: 'num' }, 'Clicked'), h('th'))),
      h('tbody', null, rows))),
    h('p', { class: 'note' }, 'Occasion dates follow the Umm al-Qura calendar; the moon sighting can move them by a day.'));
}

// ---------- Campaigns ----------
async function campaignsTab(editId) {
  await banner();
  const [d, msgs] = await Promise.all([api('GET', '/campaigns'), api('GET', '/messages')]);
  const editing = editId === 'new' ? {} : d.campaigns.find((c) => c.id === editId);
  show(h('h1', null, 'Campaigns'),
    h('p', { class: 'lead' }, 'One approved message, to a chosen group, at a chosen time, with its own label so the site counts the visits, bookings and new clients it brings. A campaign can carry its own discount code, which the site then accepts at booking.'),
    isManager() && !editing ? h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => campaignsTab('new') }, '+ New campaign')) : null,
    editing ? campaignForm(editing, d, msgs.messages) : null,
    h('p'),
    d.campaigns.length ? d.campaigns.map((c) => campaignCard(c, d.modes)) : h('p', { class: 'note' }, 'No campaign yet.'));
}

function campaignCard(c, modes) {
  const f = c.figures, s = f.site;
  const fig = (n, label) => h('div', null, h('b', null, n), h('span', null, label));
  const costPer = s && c.budgetCents != null && s.newClients ? usd(Math.round(c.budgetCents / s.newClients)) : '–';
  return h('section', { class: 'card camp s-' + c.status },
    h('div', { class: 'row' }, h('h2', { style: null }, c.name), chip(c.status), h('span', { class: 'note' }, 'label: ' + c.label), h('span', { class: 'spacer' }),
      isManager() && c.status === 'draft' ? h('button', { class: 'btn light', onclick: () => campaignsTab(c.id) }, 'Change') : null,
      isManager() && c.status === 'draft' ? h('button', { class: 'btn', onclick: act(async () => {
        if (!confirm(`Schedule “${c.name}” for ${when(c.sendAt)} to about ${c.reach} people?`)) return;
        await api('POST', `/campaigns/${c.id}/schedule`); toast('Scheduled.'); campaignsTab();
      }) }, 'Schedule') : null,
      isManager() && c.status === 'scheduled' ? h('button', { class: 'btn light', onclick: act(async () => { await api('POST', `/campaigns/${c.id}/stop`); toast('Back to draft.'); campaignsTab(); }) }, 'Back to draft') : null,
      isManager() && ['testing', 'sending'].includes(c.status) ? h('button', { class: 'btn danger', onclick: act(async () => {
        if (!confirm('Stop this campaign? Emails not yet sent will not be sent.')) return;
        await api('POST', `/campaigns/${c.id}/stop`); toast('Stopped.'); campaignsTab();
      }) }, 'Stop') : null),
    h('p', { class: 'note' }, [
      c.message ? `Message: ${c.message.name}` : 'No message chosen',
      c.sendAt ? `Send: ${when(c.sendAt)}` : 'No time chosen',
      `Group: about ${num(c.reach)} people`,
      c.code ? `Code ${c.code} (${c.codePercent}% off${c.codeMode ? ', ' + modes[c.codeMode].toLowerCase() + ' only' : ''}${c.codeEnds ? ', until ' + c.codeEnds : ''})` : null,
      c.testSubjects ? `Tries two subject lines${c.winner ? ': ' + c.winner.toUpperCase() + ' won' : ''}` : null,
      c.goal ? `Goal: ${c.goal}` : null,
    ].filter(Boolean).join(' · ')),
    c.status === 'draft' ? null : h('div', null,
      h('h3', null, 'Campaign figures'),
      h('div', { class: 'figs' }, fig(num(f.sent), f.kept ? 'emails (test mode: kept)' : 'emails sent'), fig(num(f.clicked), 'clicked'),
        fig(f.clickRate == null ? '–' : f.clickRate + '%', 'click rate'), fig(num(f.unsubscribed), 'stopped the news'), fig(num(f.queued), 'waiting'),
        f.skipped ? fig(num(f.skipped), 'not sent (limit, stopped…)') : null, f.failed ? fig(num(f.failed), 'could not be sent') : null),
      f.variants ? h('p', { class: 'note' }, f.variants.map((v) => `Subject ${v.v.toUpperCase()}: ${v.sent} sent, ${v.clicked} clicked`).join(' · ')) : null,
      h('h3', null, 'What it brought, as the site counts it'),
      s ? h('div', { class: 'figs' }, fig(num(s.visits), 'visits'), fig(num(s.formStarts), 'started booking'), fig(num(s.bookings), 'bookings'), fig(num(s.paidBookings), 'paid'),
        fig(num(s.newClients), 'new clients'), fig(usd(s.revenueUsdCents), 'paid in total'),
        c.budgetCents != null ? fig(costPer, 'cost per new client') : null,
        c.targetClients ? fig(`${num(s.newClients)} / ${num(c.targetClients)}`, 'of the target') : null)
        : h('p', { class: 'note' }, 'Not brought from the site yet (every hour, once the campaign has started).'),
      s ? h('p', { class: 'note' }, 'Brought from the site ' + when(s.fetchedAt)) : null));
}

function campaignForm(c, d, allMessages) {
  const approved = allMessages.filter((m) => m.status === 'approved' || m.id === c.messageId);
  const a = c.audience || {};
  const inp = (name, value, type = 'text', extra = {}) => h('input', { type, name, value: value ?? '', ...extra });
  const name = inp('name', c.name, 'text', { maxlength: 100 }), label = inp('label', c.label, 'text', { maxlength: 40, placeholder: 'ramadan1448' });
  const goal = inp('goal', c.goal, 'text', { maxlength: 300 }), budget = inp('budget', c.budgetCents != null ? c.budgetCents / 100 : '', 'number', { min: 0, step: 1 });
  const target = inp('target', c.targetClients, 'number', { min: 0, step: 1 });
  const message = h('select', null, h('option', { value: '' }, '— choose an approved message —'), approved.map((m) => h('option', { value: m.id, selected: m.id === c.messageId }, m.name + (m.status === 'approved' ? '' : ' (not approved)'))));
  const checks = (values, chosen, names = {}) => h('div', { class: 'checks' }, values.map((v) => h('label', null, h('input', { type: 'checkbox', value: v, checked: (chosen || []).includes(v) }), names[v] || v)));
  const langs = checks(d.languages, a.languages, LANG_NAMES), plans = checks(['active', 'ended', 'none', 'signup'], a.plans, PLAN_NAMES);
  const countries = inp('countries', (a.countries || []).join(', '), 'text', { placeholder: 'Leave empty for every country', list: 'countryList' });
  const reach = h('b');
  const picked = (box) => [...box.querySelectorAll('input:checked')].map((i) => i.value);
  const audienceNow = () => ({ languages: picked(langs), plans: picked(plans), countries: countries.value.split(',').map((x) => x.trim()).filter(Boolean) });
  const count = async () => { try { reach.textContent = num((await api('POST', '/campaigns/reach', { audience: audienceNow() })).reach); } catch { reach.textContent = '?'; } };
  for (const el of [langs, plans, countries]) el.addEventListener('change', count);
  count();
  const code = inp('code', c.code, 'text', { maxlength: 24, placeholder: 'RAMADAN15' }), pct = inp('pct', c.codePercent, 'number', { min: 1, max: 50 });
  const codeEnds = inp('codeEnds', c.codeEnds, 'date'), codeMode = h('select', null, h('option', { value: '' }, 'Every visit'), Object.entries(d.modes).map(([k, n]) => h('option', { value: k, selected: c.codeMode === k }, n + ' only')));
  const local = (sql) => { if (!sql) return ''; const t = new Date(sql.replace(' ', 'T') + 'Z'); return new Date(t - t.getTimezoneOffset() * 60e3).toISOString().slice(0, 16); };
  const sendAt = inp('sendAt', local(c.sendAt), 'datetime-local');
  const test = h('input', { type: 'checkbox', checked: c.testSubjects });
  const save = act(async () => {
    const r = await api('POST', '/campaigns', {
      id: c.id, name: name.value, label: label.value, goal: goal.value, budget: budget.value, targetClients: target.value, messageId: message.value || null,
      audience: audienceNow(), code: code.value, codePercent: Number(pct.value), codeEnds: codeEnds.value, codeMode: codeMode.value,
      sendAt: sendAt.value ? new Date(sendAt.value).toISOString() : null, testSubjects: test.checked,
    });
    toast('Saved as a draft. Press “Schedule” when it is ready.');
    campaignsTab();
    return r;
  });
  return h('section', { class: 'card' }, h('h2', null, c.id ? 'Change campaign' : 'New campaign'),
    h('datalist', { id: 'countryList' }, d.countries.map((x) => h('option', { value: x }))),
    h('div', { class: 'two' },
      field('Name', name), field('Label', label, 'small letters and digits; the site counts bookings by it'),
      field('Goal', goal, 'optional, for example “40 new clients before Ramadan”'), field('Message', message),
      field('Budget in US dollars', budget, 'optional: what this campaign costs'), field('Target: new clients', target, 'optional')),
    h('h3', null, 'Who receives it'),
    field('Languages', langs, 'none ticked = every language'),
    field('Plan', plans, 'none ticked = everyone'),
    field('Countries', countries, 'separate with commas'),
    h('p', null, 'About ', reach, ' people are in this group now.'),
    h('h3', null, 'Discount code (optional)'),
    h('div', { class: 'two' }, field('Code', code, 'capital letters and digits'), field('Percent off', pct, '1 to 50')),
    h('div', { class: 'two' }, field('Last day', codeEnds, 'optional'), field('Works for', codeMode, 'individual visits are few each day')),
    h('p', { class: 'note' }, 'The code goes to the site by itself when the campaign is scheduled, and is accepted once per client.'),
    h('h3', null, 'When'),
    h('div', { class: 'two' }, field('Send at (your time)', sendAt), h('label', { class: 'checks f' }, test, ' Try the two subject lines on a small group first (needs 100 people or more; the one clicked more goes to everyone else after 4 hours)')),
    h('p', { class: 'note' }, 'Each person receives it from 9:00 their own time if this time is at night where they live.'),
    h('div', { class: 'row' }, h('button', { class: 'btn', onclick: save }, 'Save as draft'), h('button', { class: 'btn light', onclick: () => campaignsTab() }, 'Cancel')));
}

// ---------- Settings ----------
// Settings → Sign-in code: switching the second step on (with the phone app) or off.
function codeCard() {
  const box = h('section', { class: 'card' }, h('h2', null, 'Sign-in code'), h('p', { class: 'note' }, 'Loading…'));
  const draw = async () => {
    const s = await api('GET', '/code');
    if (s.on) {
      const pw = h('input', { type: 'password', autocomplete: 'current-password' });
      box.replaceChildren(h('h2', null, 'Sign-in code'),
        h('p', null, h('span', { class: 'chip ok' }, 'On'), ' ', h('span', { class: 'note' }, `since ${when(s.since)} · ${s.recoveryLeft} recovery code${s.recoveryLeft === 1 ? '' : 's'} left`)),
        h('p', { class: 'note' }, 'Each sign-in asks for the 6-digit code from the app on your phone, after the password.'),
        s.recoveryLeft <= 2 ? h('p', { class: 'err' }, 'Few recovery codes are left. Switch the code off and on again to get 8 new ones.') : null,
        h('details', null, h('summary', null, 'Switch it off'), field('Your password', pw),
          h('button', { class: 'btn light', onclick: act(async () => { await api('POST', '/code/off', { password: pw.value }); toast('Sign-in code switched off.'); settings(); }) }, 'Switch off')));
      return;
    }
    box.replaceChildren(h('h2', null, 'Sign-in code'),
      h('p', null, h('span', { class: 'chip warn' }, 'Off')),
      h('p', { class: 'note' }, 'This system holds the email of every client who receives news. With a sign-in code, a stolen password is not enough to get in: each sign-in also needs a code from an app on your phone. Free apps: Google Authenticator, Microsoft Authenticator.'),
      h('button', { class: 'btn', onclick: act(async () => {
        const st = await api('POST', '/code/start');
        const code = h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 6, class: 'codeinput' });
        box.replaceChildren(h('h2', null, 'Sign-in code'),
          h('ol', { class: 'steps' },
            h('li', null, 'Install Google Authenticator or Microsoft Authenticator on your phone (free).'),
            h('li', null, 'In the app, press + and “Scan a QR code”, and scan this:'),
            h('li', null, 'Type the 6-digit code the app now shows, and press Confirm.')),
          h('img', { src: st.qr, alt: 'QR code for the authenticator app', width: 200, height: 200, class: 'qr' }),
          h('p', { class: 'note' }, 'Cannot scan? Choose “Enter a setup key” in the app and type: ', h('code', { class: 'secret' }, st.secret.replace(/(.{4})/g, '$1 ').trim())),
          field('Code from the app', code),
          h('div', { class: 'row' },
            h('button', { class: 'btn', onclick: act(async () => {
              const r = await api('POST', '/code/confirm', { code: code.value });
              const list = r.recovery.join('\n');
              box.replaceChildren(h('h2', null, 'Sign-in code is on'),
                h('p', null, h('b', null, 'Keep these 8 recovery codes somewhere safe, away from your phone (printed, or in a password manager).'),
                  ' If you lose the phone, each one lets you sign in once. They are shown only now.'),
                h('pre', { class: 'recovery', dir: 'ltr' }, list),
                h('div', { class: 'row' }, copyBtn(list, 'Copy the codes'), h('button', { class: 'btn', onclick: () => settings() }, 'I have kept them')));
            }) }, 'Confirm'),
            h('button', { class: 'btn light', onclick: () => draw() }, 'Cancel')));
        code.focus();
      }) }, 'Switch on sign-in codes'));
  };
  draw().catch((e) => box.replaceChildren(h('h2', null, 'Sign-in code'), h('p', { class: 'err' }, e.message)));
  return box;
}

// The letterhead comes from the website through the Link (src/brand.js); this card says when it was last brought.
function letterheadCard() {
  const box = h('section', { class: 'card' }, h('h2', null, 'Letterhead from the website'), h('p', { class: 'note' }, 'Loading…'));
  const fill = (st) => {
    box.replaceChildren(...[h('h2', null, 'Letterhead from the website'),
      h('p', { class: 'note' }, 'The emails, posters, letters and these screens use the website\'s logo, colours, line under the name and business details. They are brought again at every sync.'),
      h('p', { class: st.fetched ? 'note' : 'err' }, st.fetched ? `Last brought: ${when(st.fetchedAt.replace('T', ' ').slice(0, 19))}` : 'Not brought yet: the starting colours are used until the first sync with the website.'),
      st.details && st.details.name ? h('p', null, st.details.name, st.details.reg ? ` · C.R. ${st.details.reg}` : '') : null,
      st.missing && st.missing.length ? h('p', { class: 'err' }, `Business details not set on the website yet: ${st.missing.join(', ')}. Letters cannot be issued until they are.`) : null,
      h('button', { class: 'btn light', onclick: act(async () => { fill(await api('POST', '/stationery/refresh')); toast('Brought again.'); }) }, 'Bring it again')].filter(Boolean));
  };
  api('GET', '/stationery').then(fill, () => box.replaceChildren(h('h2', null, 'Letterhead from the website'), h('p', { class: 'err' }, 'Could not read it.')));
  return box;
}

async function settings() {
  await banner();
  const s = await api('GET', '/settings');
  const cap = h('input', { type: 'number', min: 1, max: 7, value: s.weeklyCap });
  const maxCost = h('input', { type: 'number', min: 1, step: 1, value: s.maxCost ?? '' });
  const cur = h('input', { type: 'password', autocomplete: 'current-password' }), next = h('input', { type: 'password', autocomplete: 'new-password' });
  const nu = { email: h('input', { type: 'email' }), name: h('input', { type: 'text' }), role: h('select', null, h('option', { value: 'reviewer' }, 'Reviewer'), h('option', { value: 'manager' }, 'Manager')), password: h('input', { type: 'password', autocomplete: 'new-password' }) };
  const auditBox = h('div');
  show(h('h1', null, 'Settings'),
    h('div', { class: 'grid' },
      h('section', { class: 'card' }, h('h2', null, 'Sending'),
        field('News emails per person, at most, in 7 days', cap, 'the confirmation email does not count'),
        field('The most a new client may cost, in US dollars', maxCost, 'optional: a campaign that goes over it raises a warning. Empty = warn when a new client costs more than they paid'),
        isManager() ? h('button', { class: 'btn', onclick: act(async () => { await api('PUT', '/settings', { weeklyCap: Number(cap.value), maxCost: maxCost.value }); toast('Saved.'); }) }, 'Save') : null,
        h('p', { class: 'note' }, s.sending === 'smtp' ? 'Emails are sent through the email service set in SMTP_URL.' : 'Test mode: SMTP_URL is not set, so emails are kept in the outbox and nobody receives them.'),
        h('p', { class: 'note' }, s.feedback ? 'Bounces and spam complaints are received from the email service.' : 'Bounces and spam complaints are not received yet: set SES_TOPIC_ARN (see the README, step 7).'),
        h('p', { class: 'note' }, `The site: ${s.siteUrl || 'not set'} · this system: ${s.publicUrl || 'not set'}`),
        h('p', { class: s.backup && s.backup.ok === false ? 'err' : 'note' }, !s.backup ? 'Backups are switched off (BACKUP_DIR=off).'
          : s.backup.ok === false ? `The last backup failed (${when(s.backup.at.replace('T', ' ').slice(0, 19))}): ${s.backup.error}`
            : s.backup.at ? `Backups: a copy every day, the newest ${s.backup.keep} kept. Last checked ${when(s.backup.at.replace('T', ' ').slice(0, 19))}.` : 'Backups: a copy every day; the first is made a moment after the system starts.')),
      letterheadCard(),
      codeCard(),
      h('section', { class: 'card' }, h('h2', null, 'Your password'),
        field('Current password', cur), field('New password', next, '10 characters or more'),
        h('button', { class: 'btn', onclick: act(async () => { await api('POST', '/password', { current: cur.value, next: next.value }); cur.value = next.value = ''; toast('Password changed.'); }) }, 'Change password'))),
    isManager() ? h('section', { class: 'card' }, h('h2', null, 'Logins'),
      h('table', null, h('tbody', null, s.users.map((u) => h('tr', null, h('td', null, u.name), h('td', null, u.email), h('td', null, u.role === 'manager' ? 'Marketing Manager' : 'Reviewer'),
        h('td', null, u.active ? h('span', { class: 'chip ok' }, 'Active') : h('span', { class: 'chip' }, 'Switched off')),
        h('td', null, u.code ? h('span', { class: 'chip ok' }, 'Sign-in code on') : h('span', { class: 'chip warn' }, 'Password only')),
        h('td', { class: 'num' }, u.id === me.id ? null : h('button', { class: 'btn light', onclick: act(async () => { await api('POST', `/users/${u.id}/active`, { on: !u.active }); settings(); }) }, u.active ? 'Switch off' : 'Switch on')))))),
      h('h3', null, 'Add a login'),
      h('div', { class: 'two' }, field('Email', nu.email), field('Name', nu.name), field('Role', nu.role, 'a Reviewer checks the wording of messages'), field('Password', nu.password, '10 characters or more')),
      h('button', { class: 'btn', onclick: act(async () => {
        await api('POST', '/users', { email: nu.email.value, name: nu.name.value, role: nu.role.value, password: nu.password.value }); toast('Login added.'); settings();
      }) }, 'Add login')) : null,
    isManager() ? h('section', { class: 'card' }, h('h2', null, 'Record of actions'), h('button', { class: 'btn light', onclick: act(async () => {
      const r = await api('GET', '/audit');
      auditBox.replaceChildren(h('div', { class: 'scroll' }, h('table', null, h('tbody', null, r.rows.map((x) => h('tr', null, h('td', null, when(x.at)), h('td', null, x.name || 'System'), h('td', null, x.action), h('td', { class: 'note' }, x.detail || '')))))));
    }) }, 'Show the last 200'), auditBox) : null);
}

// ---------- Content (words for adverts and posts; approved like messages) ----------
const copyBtn = (getText, label = 'Copy') => h('button', { type: 'button', class: 'btn light small', onclick: act(async (e) => {
  const t = typeof getText === 'function' ? getText() : getText;
  const b = e.currentTarget;
  try { await navigator.clipboard.writeText(t); } catch { toast('Select the text and copy it.', true); return; }
  b.textContent = 'Copied'; setTimeout(() => { b.textContent = label; }, 1500);
}) }, label);
const clen = (s) => [...String(s)].length;
const dayLabel = (iso) => (iso ? new Date(iso + 'T00:00:00Z').toLocaleDateString(window.UILang?.locale || 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '–');
const addDays = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

async function contentTab(selectedId) {
  await banner();
  const d = await api('GET', '/content');
  const current = d.content.find((c) => c.id === selectedId) || (selectedId === 'new' ? null : d.content[0]) || null;
  const draftPick = h('select', null, h('option', { value: '' }, '— a ready-written draft —'), d.drafts.map((x) => h('option', { value: x.key }, x.name)));
  const listBox = h('div', { class: 'list' },
    h('button', { type: 'button', onclick: () => contentTab('new'), 'aria-current': String(!current) }, h('b', null, '+ New, blank'), h('span', { class: 'note' }, 'Write your own')),
    h('div', { class: 'card tight' }, h('span', { class: 'note' }, 'Or start from a draft (it still needs checking and approval):'), draftPick,
      h('button', { class: 'btn light small', type: 'button', onclick: act(async () => {
        if (!draftPick.value) return toast('Choose a draft first.', true);
        const occ = d.drafts.find((x) => x.key === draftPick.value).occasion;
        const o = occ && d.occasions.find((x) => x.key === occ);
        const r = await api('POST', '/content/from-draft', { key: draftPick.value, plannedOn: o ? addDays(o.date, -21) : null });
        toast('Draft added. Read it, correct it, then have it checked and approved.'); contentTab(r.content.id);
      }) }, 'Add this draft')),
    d.content.map((c) => h('button', { type: 'button', 'aria-current': String(current && current.id === c.id), onclick: () => contentTab(c.id) },
      h('b', null, c.name), chip(c.status), ' ', h('span', { class: 'note' }, `${c.kindName.split(' (')[0]} · ${Object.keys(c.texts).join(', ')}${c.plannedOn ? ' · for ' + dayLabel(c.plannedOn) : ''}`))));
  const occ = h('section', { class: 'card' }, h('h2', null, 'Coming occasions'),
    h('p', { class: 'note' }, 'Adverts for an occasion are best ready about three weeks before it, so they can run in the days before it begins.'),
    h('div', { class: 'scroll' }, h('table', null, h('thead', null, h('tr', null, h('th', null, 'Occasion'), h('th', null, 'Begins (Umm al-Qura)'), h('th', null, 'Have the words ready by'), h('th', { class: 'num' }, 'Pieces planned'))),
      h('tbody', null, d.occasions.slice().sort((a, b) => (a.date < b.date ? -1 : 1)).map((o) => h('tr', null, h('td', null, o.name), h('td', null, dayLabel(o.date)), h('td', null, dayLabel(addDays(o.date, -21))),
        h('td', { class: 'num' }, num(d.content.filter((c) => c.occasion === o.key).length))))))));
  show(h('h1', null, 'Content'),
    h('p', { class: 'lead' }, 'The words for adverts and posts, in each language. As with messages, nothing is used in public until the Marketing Manager approves it; religious wording is checked first; any change makes it a draft again. Each kind follows the platform’s limits, which are counted as you type. Pictures and videos are made from real photos and film taken by our own team, as the brief says: never invented or AI-made.'),
    occ,
    await packageCard(),
    h('div', { class: 'split' }, listBox, contentEditor(current, d)));
}

function contentEditor(c, d) {
  const texts = JSON.parse(JSON.stringify(c ? c.texts : {}));
  let lang = c && !c.texts.en ? Object.keys(c.texts)[0] : 'en';
  const name = h('input', { type: 'text', value: c ? c.name : '', maxlength: 100, placeholder: 'For example: Ramadan picture ad' });
  const kind = h('select', null, Object.entries(d.kinds).map(([k, x]) => h('option', { value: k, selected: c ? c.kind === k : k === 'social_ad' }, x.name)));
  const religious = h('input', { type: 'checkbox', checked: c ? c.religious : true });
  const occasion = h('select', null, h('option', { value: '' }, 'None'), d.occasions.map((o) => h('option', { value: o.key, selected: c && c.occasion === o.key }, o.name)));
  const planned = h('input', { type: 'date', value: c && c.plannedOn ? c.plannedOn : '' });
  const cta = h('select', null, d.ctas.map((x) => h('option', { value: x, selected: c && c.cta === x }, x)));
  const brief = h('textarea', { maxlength: 2000, rows: 4, class: 'short', placeholder: 'The picture or video: what it shows, who films it. Real photos from our own team only.' }, c ? c.brief : '');
  const headlines = h('textarea', { maxlength: 2000, class: 'short' }), body = h('textarea', { maxlength: 4000 });
  const hCount = h('div', { class: 'counts' }), bCount = h('div', { class: 'counts' });
  const hLabel = h('span'), bLabel = h('span');
  const ctaBox = field('Button on the advert', cta);
  const langBar = h('div', { class: 'langs', role: 'tablist' });
  const K = () => d.kinds[kind.value];
  // Live counts: each line against its limit.
  const count = () => {
    const k = K();
    const line = (s, max) => h('span', { class: clen(s) > max ? 'over' : '' }, `${clen(s)}/${max}`);
    const hl = headlines.value.split('\n').filter((x) => x.trim());
    hCount.replaceChildren(...[...(hl.length ? hl.map((x) => line(x.trim(), k.headlines.each)) : [h('span', { class: 'note' }, k.headlines.optional ? 'optional' : 'empty')]),
      k.headlines.lines ? h('span', { class: hl.length < k.headlines.min || hl.length > k.headlines.max ? 'over' : 'note' }, ` · ${hl.length} of ${k.headlines.min}–${k.headlines.max}`) : null].filter(Boolean));
    if (k.body.lines) {
      const bl = body.value.split('\n').filter((x) => x.trim());
      bCount.replaceChildren(...bl.map((x) => line(x.trim(), k.body.each)), h('span', { class: bl.length < k.body.min || bl.length > k.body.max ? 'over' : 'note' }, ` · ${bl.length} of ${k.body.min}–${k.body.max}`));
    } else {
      const n = clen(body.value.trim());
      bCount.replaceChildren(...[h('span', { class: n > k.body.total ? 'over' : k.body.soft && n > k.body.soft ? 'soft' : '' }, `${n}/${k.body.total}`),
        k.body.soft ? h('span', { class: 'note' }, ` · the first ${k.body.soft} show before “more”`) : null].filter(Boolean));
    }
  };
  const relabel = () => {
    const k = K();
    hLabel.replaceChildren(k.headlines.label, h('small', null, ' · ' + k.headlines.help));
    bLabel.replaceChildren(k.body.label, h('small', null, ' · ' + k.body.help));
    headlines.rows = k.headlines.lines ? 8 : 2;
    ctaBox.hidden = !k.cta;
    count();
  };
  const keep = () => { texts[lang] = { headlines: headlines.value, body: body.value }; };
  const paint = () => {
    const t = texts[lang] || {};
    headlines.value = t.headlines || ''; body.value = t.body || '';
    for (const el of [headlines, body]) { el.dir = RTL.has(lang) ? 'rtl' : 'ltr'; el.lang = lang; }
    const has = (l) => texts[l] && (texts[l].headlines || texts[l].body);
    langBar.replaceChildren(...d.languages.map((l) => h('button', { type: 'button', class: has(l) ? 'has' : '', 'aria-current': String(l === lang),
      onclick: () => { keep(); lang = l; paint(); } }, LANG_NAMES[l] + (has(l) ? ' ✓' : ''))));
    count();
  };
  headlines.addEventListener('input', count); body.addEventListener('input', count); kind.addEventListener('change', relabel);
  relabel(); paint();
  const save = act(async () => {
    keep();
    const r = await api('POST', '/content', { id: c && c.id, name: name.value, kind: kind.value, religious: religious.checked, occasion: occasion.value, plannedOn: planned.value, cta: cta.value, brief: brief.value, texts });
    toast(c && c.status === 'approved' ? 'Saved. It is a draft again and needs approval.' : 'Saved.');
    contentTab(r.content.id);
  });
  const problems = c ? Object.entries(c.checks).flatMap(([l, x]) => x.problems.map((p) => `${LANG_NAMES[l]}: ${p}`)) : [];
  const notes = c ? Object.entries(c.checks).flatMap(([l, x]) => x.notes.map((p) => `${LANG_NAMES[l]}: ${p}`)) : [];
  return h('section', { class: 'card' },
    c ? h('div', { class: 'row' }, chip(c.status),
      c.checked ? h('span', { class: 'note' }, `Wording checked by ${c.checked.by}, ${when(c.checked.at)}`) : c.religious ? h('span', { class: 'note' }, 'Wording not checked yet') : null,
      c.approved ? h('span', { class: 'note' }, `· approved by ${c.approved.by}, ${when(c.approved.at)}`) : null) : null,
    c && c.usedBy.length ? h('p', { class: 'note' }, 'Used by the advert' + (c.usedBy.length > 1 ? 's ' : ' ') + c.usedBy.map((a) => '“' + a.name + '”').join(', ')) : null,
    problems.length ? h('ul', { class: 'err' }, problems.map((p) => h('li', null, p))) : null,
    notes.length ? h('ul', { class: 'note' }, notes.map((p) => h('li', null, p))) : null,
    h('div', { class: 'two' }, field('Name (only you see it)', name), field('Kind', kind), field('For the occasion', occasion), field('Planned for', planned, 'optional')),
    h('label', { class: 'checks' }, religious, ' It speaks of religious matters (its wording must be checked before approval)'),
    ctaBox,
    field('Brief for the picture or video', brief),
    h('p', null),
    langBar,
    h('div', { class: 'rtlbox' },
      h('label', { class: 'f' }, hLabel, headlines, hCount),
      h('label', { class: 'f' }, bLabel, body, bCount)),
    h('p', { class: 'note' }, '{code} and {percent} become the advert’s discount code and percent on its setup sheet. A language left empty is simply not used: an advert can only run in the languages written here.'),
    h('div', { class: 'row' },
      h('button', { class: 'btn', onclick: save }, 'Save'),
      copyBtn(() => headlines.value, 'Copy headline'), copyBtn(() => body.value, 'Copy text'),
      c && c.status !== 'approved' ? h('button', { class: 'btn light', onclick: act(async () => { await api('POST', `/content/${c.id}/check`); toast('Wording marked as checked.'); contentTab(c.id); }) }, 'Wording checked') : null,
      c && c.status !== 'approved' && isManager() ? h('button', { class: 'btn light', onclick: act(async () => {
        if (!confirm('Approve it? It can then be used in adverts and posts.')) return;
        await api('POST', `/content/${c.id}/approve`); toast('Approved.'); contentTab(c.id);
      }) }, 'Approve') : null,
      h('span', { class: 'spacer' }),
      c && isManager() ? h('button', { class: 'btn danger', onclick: act(async () => { if (!confirm('Delete it?')) return; await api('DELETE', `/content/${c.id}`); toast('Deleted.'); contentTab(); }) }, 'Delete') : null));
}

// ---------- Ads (run by hand on each platform; prepared, counted and watched here) ----------
const AD_STATUS = { draft: ['Being prepared', ''], running: ['Running', 'ok'], paused: ['Paused', 'warn'], ended: ['Ended', ''] };
const adChip = (s) => h('span', { class: 'chip ' + AD_STATUS[s][1] }, AD_STATUS[s][0]);
const money = (c) => (c == null ? '–' : '$' + (c / 100).toLocaleString('en', { maximumFractionDigits: c < 1000 ? 2 : 0 }));

async function adsTab(openId) {
  await banner();
  const d = await api('GET', '/ads');
  if (openId === 'new' || d.ads.some((a) => a.id === openId)) return adDetail(d, d.ads.find((a) => a.id === openId) || null);
  const live = d.ads.filter((a) => a.status !== 'draft');
  const tot = (k) => live.reduce((t, a) => t + ((a.results && a.results[k]) || 0), 0);
  const spend = tot('spendCents'), clients = tot('newClients'), revenue = tot('revenueCents');
  const tile = (n, label) => h('div', { class: 'tile' }, h('b', null, n), h('span', null, label));
  const importBox = h('details', { class: 'card' }, h('summary', null, h('b', null, 'Import a report from a platform (impressions and clicks)')), adImport(d));
  show(h('h1', null, 'Ads'),
    h('p', { class: 'lead' }, 'Adverts are run by hand in each platform’s own ad manager. This tab prepares each one (links the website counts, discount code, search words, approved words and a step-by-step setup sheet), then brings back what it achieved and warns you when it costs too much. There is no tracking code on the website.'),
    h('div', { class: 'grid' },
      h('section', { class: 'card' }, h('h2', null, 'Broad'), h('p', { class: 'note' }, 'Shown to many people in the countries and languages you choose, most of whom have not heard of us (Instagram, Facebook, YouTube, TikTok). Good before Ramadan and the big occasions. Judge it over weeks: cost per visit first, new clients later.')),
      h('section', { class: 'card' }, h('h2', null, 'Targeted'), h('p', { class: 'note' }, 'Shown to people already looking: Google searches for the words you choose, or a narrow group of countries and languages. Judge it by what each new client costs. Platforms do not allow choosing people by religion.'))),
    h('div', { class: 'tiles' },
      tile(num(d.ads.filter((a) => a.status === 'running').length), 'Adverts running'),
      tile(money(spend), 'Spent (recorded in Finance)'),
      tile(num(clients), 'New paying clients'),
      tile(clients && spend ? money(Math.round(spend / clients)) : '–', 'Cost per new client'),
      tile(spend ? '$' + (revenue / spend).toFixed(2) : '–', 'Paid back for each $1')),
    h('div', { class: 'row' },
      isManager() ? h('button', { class: 'btn', onclick: () => adsTab('new') }, '+ New advert') : null,
      h('button', { class: 'btn light', onclick: act(async () => { await api('POST', '/ads/refresh'); toast('Figures brought from the website.'); adsTab(); }) }, 'Bring the latest figures')),
    h('p'),
    d.ads.length ? h('section', { class: 'card scroll' }, h('table', null,
      h('thead', null, h('tr', null, ['Advert', 'Platform', 'Kind', 'State', 'Budget', 'Spent', 'Visits', 'New clients', 'Cost per new client', 'Back per $1'].map((x, i) => h('th', { class: i > 3 ? 'num' : null }, x)))),
      h('tbody', null, d.ads.map((a) => {
        const r = a.results || {};
        return h('tr', { class: 'click', onclick: () => adsTab(a.id) },
          h('td', null, h('b', null, a.name), h('div', { class: 'note' }, a.label)), h('td', null, a.platformName), h('td', null, a.reach === 'broad' ? 'Broad' : 'Targeted'),
          h('td', null, adChip(a.status)), h('td', { class: 'num' }, money(a.budgetCents)), h('td', { class: 'num' }, money(r.spendCents)), h('td', { class: 'num' }, num(r.visits)),
          h('td', { class: 'num' }, num(r.newClients)), h('td', { class: 'num' }, money(r.costPerClient)), h('td', { class: 'num' }, r.returnPerDollar == null ? '–' : '$' + r.returnPerDollar.toFixed(2)));
      })))) : h('section', { class: 'card' }, h('p', { class: 'note' }, 'No adverts yet. Start with the words in the Content tab, then make the advert here.')),
    importBox,
    h('p', { class: 'note' }, 'Spend comes from the Staff App’s Finance, where each payment to a platform is recorded with the advert’s label. The full judgement, with how long the clients stay, is in the Analysis Section under Marketing results.'));
}

function adImport(d) {
  const platform = h('select', null, Object.entries(d.platforms).map(([k, p]) => h('option', { value: k }, p.name)));
  const file = h('input', { type: 'file', accept: '.csv,text/csv' });
  const from = h('input', { type: 'date' }), to = h('input', { type: 'date' });
  const out = h('div');
  return h('div', null,
    h('p', { class: 'note' }, 'Export the report as CSV from the platform, with the columns “Campaign name”, “Day” (or the dates), “Impressions” and “Clicks”. The campaign names must be the adverts’ labels, as the setup sheet says. Importing the same days again replaces them.'),
    h('div', { class: 'two' }, field('Platform', platform), field('Report file', file), field('First day', from, 'only if the report has no date column'), field('Last day', to)),
    h('button', { class: 'btn', onclick: act(async () => {
      if (!file.files[0]) return toast('Choose the report file.', true);
      const csv = await file.files[0].text();
      const r = await api('POST', '/ads/import', { platform: platform.value, csv, from: from.value, to: to.value });
      out.replaceChildren(...[h('p', { class: 'note' }, `Imported ${num(r.rows)} rows from ${r.from} to ${r.to}: ${num(r.impressions)} impressions, ${num(r.clicks)} clicks.`),
        r.unknown && r.unknown.length ? h('p', { class: 'err' }, 'These campaign names match no advert label here: ' + r.unknown.join(', ') + '. Rename them on the platform to the advert’s label.') : null].filter(Boolean));
      toast('Imported.');
    }) }, 'Import'), out);
}

async function adDetail(d, a) {
  const editable = isManager() && (!a || a.status !== 'ended');
  const locked = a && a.status !== 'draft';
  const f = {
    name: h('input', { type: 'text', maxlength: 100, value: a ? a.name : '', placeholder: 'For example: Ramadan, Urdu speakers, Instagram and Facebook' }),
    platform: h('select', null, Object.entries(d.platforms).map(([k, p]) => h('option', { value: k, selected: a ? a.platform === k : k === 'meta' }, p.name))),
    reach: h('select', null, h('option', { value: 'broad', selected: a && a.reach === 'broad' }, 'Broad: many people in chosen countries'), h('option', { value: 'targeted', selected: a && a.reach === 'targeted' }, 'Targeted: people already looking')),
    label: h('input', { type: 'text', maxlength: 40, value: a ? a.label : '', disabled: locked, placeholder: 'ad-ramadan-ur' }),
    landing: h('select', null, Object.entries(d.landings).map(([k, l]) => h('option', { value: k, selected: a && a.landing === k }, l.name))),
    countries: h('textarea', { class: 'short', rows: 2, placeholder: 'One per line or separated by commas' }, a ? a.countries.join(', ') : ''),
    content: h('select', null, h('option', { value: '' }, '— choose approved words from the Content tab —'), d.content.map((c) => h('option', { value: c.id, selected: a && a.contentId === c.id }, `${c.name} (${c.status === 'approved' ? 'approved' : 'not approved yet'}; ${c.languages.join(', ')})`))),
    keywords: h('textarea', { class: 'short', rows: 5 }, a ? a.keywords : ''),
    negatives: h('textarea', { class: 'short', rows: 3 }, a ? a.negatives : ''),
    code: h('input', { type: 'text', maxlength: 24, value: a && a.code ? a.code : '', disabled: locked, placeholder: 'optional, for example QURAN10' }),
    codePercent: h('input', { type: 'number', min: 1, max: 50, value: a && a.codePercent ? a.codePercent : '' }),
    codeEnds: h('input', { type: 'date', value: a && a.codeEnds ? a.codeEnds : '' }),
    budget: h('input', { type: 'number', min: 0, step: 1, value: a && a.budgetCents != null ? a.budgetCents / 100 : '' }),
    starts: h('input', { type: 'date', value: a && a.starts ? a.starts : '' }),
    ends: h('input', { type: 'date', value: a && a.ends ? a.ends : '' }),
    goal: h('input', { type: 'text', maxlength: 300, value: a ? a.goal : '', placeholder: 'optional, for example 10 new clients at under $30 each' }),
  };
  const langs = h('div', { class: 'checks' }, d.languages.map((l) => h('label', null, h('input', { type: 'checkbox', value: l, checked: a ? a.languages.includes(l) : l === 'en' }), LANG_NAMES[l])));
  const chosen = () => [...langs.querySelectorAll('input:checked')].map((x) => x.value);
  f.name.addEventListener('input', () => { if (!a && !f.label.dataset.touched) f.label.value = ('ad-' + f.name.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')).slice(0, 40); });
  f.label.addEventListener('input', () => { f.label.dataset.touched = '1'; });
  const keywordBox = field('Search words', f.keywords, 'one per line; Google shows the advert when people search for them');
  const negBox = field('Words to keep out', f.negatives, 'searches with these words never show the advert (hotels, visas...)');
  const isSearch = () => f.platform.value === 'google';
  const suggest = h('div', { class: 'row' },
    h('button', { type: 'button', class: 'btn light small', onclick: () => {
      const add = [...new Set(chosen().flatMap((l) => d.countries[l] || []))];
      const have = f.countries.value.split(/\n|,/).map((x) => x.trim()).filter(Boolean);
      f.countries.value = [...new Set([...have, ...add])].join(', ');
    } }, 'Add the usual countries for these languages'),
    h('button', { type: 'button', class: 'btn light small', onclick: () => {
      const k = chosen().map((l) => d.keywords[l]).filter(Boolean);
      const merge = (box, list) => { const have = box.value.split('\n').map((x) => x.trim()).filter(Boolean); box.value = [...new Set([...have, ...list])].join('\n'); };
      merge(f.keywords, k.flatMap((x) => x.words)); merge(f.negatives, k.flatMap((x) => x.negatives));
      if (!k.length) toast('No suggested words for these languages yet; write your own.', true);
    } }, 'Add suggested search words'));
  const syncKind = () => { keywordBox.hidden = negBox.hidden = suggest.lastChild.hidden = !isSearch(); };
  f.platform.addEventListener('change', syncKind); syncKind();
  const save = act(async () => {
    const r = await api('POST', '/ads', { id: a && a.id, name: f.name.value, platform: f.platform.value, reach: f.reach.value, label: f.label.value, landing: f.landing.value,
      languages: chosen(), countries: f.countries.value.split(/\n|,/).map((x) => x.trim()).filter(Boolean), contentId: f.content.value || null,
      keywords: f.keywords.value, negatives: f.negatives.value, code: f.code.value, codePercent: f.codePercent.value, codeEnds: f.codeEnds.value,
      budget: f.budget.value, starts: f.starts.value, ends: f.ends.value, goal: f.goal.value });
    toast('Saved.'); adsTab(r.ad.id);
  });
  const status = (to, label, cls = 'btn light', ask) => h('button', { class: cls, onclick: act(async () => {
    if (ask && !confirm(ask)) return;
    await api('POST', `/ads/${a.id}/status`, { status: to }); toast('Done.'); adsTab(a.id);
  }) }, label);
  const form = h('section', { class: 'card' },
    h('h2', null, a ? 'The advert' : 'New advert'),
    a ? h('div', { class: 'row' }, adChip(a.status), a.startedAt ? h('span', { class: 'note' }, 'started ' + when(a.startedAt)) : null) : null,
    h('div', { class: 'two' }, field('Name (only you see it)', f.name), field('Label', f.label, locked ? 'in use in its links; cannot change' : 'the website counts the advert by it; use it as the campaign name on the platform'),
      field('Platform', f.platform), field('Broad or targeted', f.reach)),
    h('label', { class: 'f' }, h('span', null, 'Languages', h('small', null, ' · one advert per language on the platform, each with its own link')), langs),
    field('Countries', f.countries, 'or “Worldwide”'), suggest, h('p'),
    keywordBox, negBox,
    h('div', { class: 'two' }, field('The words', f.content, 'from the Content tab; must be approved before it starts'), field('Visitors arrive at', f.landing),
      field('Budget, US dollars', f.budget, 'in total'), field('Goal', f.goal), field('First day', f.starts), field('Last day', f.ends),
      field('Discount code', f.code, locked ? 'in use; cannot change' : 'optional; the website accepts it once the advert starts'), field('Discount, %', f.codePercent), field('Code ends', f.codeEnds, 'empty = the advert’s last day')),
    h('div', { class: 'row' },
      editable ? h('button', { class: 'btn', onclick: save }, 'Save') : null,
      h('button', { class: 'btn light', onclick: () => adsTab() }, 'Back to the list'),
      h('span', { class: 'spacer' }),
      a && isManager() && a.status === 'draft' ? status('running', 'I have started it on the platform', 'btn', 'Have you set it up and started it on the platform? Its discount code starts working on the website.') : null,
      a && isManager() && a.status === 'paused' ? status('running', 'Running again') : null,
      a && isManager() && a.status === 'running' ? status('paused', 'Paused') : null,
      a && isManager() && ['running', 'paused'].includes(a.status) ? status('ended', 'Ended', 'btn light', 'Has it been stopped on the platform? Its discount code stops working on the website.') : null,
      a && isManager() && a.status === 'draft' ? h('button', { class: 'btn danger', onclick: act(async () => { if (!confirm('Delete this advert?')) return; await api('DELETE', `/ads/${a.id}`); adsTab(); }) }, 'Delete') : null));
  if (!a) return show(h('h1', null, 'Ads'), form);

  const sh = await api('GET', `/ads/${a.id}/sheet`);
  const r = a.results;
  const res = h('section', { class: 'card' }, h('h2', null, 'What it achieved'),
    r ? h('div', null,
      h('div', { class: 'tiles' },
        [[num(r.impressions), 'Times shown (platform)'], [num(r.clicks), 'Clicks (platform)'], [r.clickRate == null ? '–' : r.clickRate + '%', 'Of those shown, clicked'],
          [num(r.visits), 'Visits counted by the website'], [num(r.bookings), 'Bookings started'], [num(r.newClients), 'New paying clients'],
          [money(r.spendCents), 'Spent' + (r.budgetUsed != null ? ` (${r.budgetUsed}% of the budget)` : '')], [money(r.costPerClick), 'Cost per click'],
          [money(r.costPerClient), 'Cost per new client'], [r.returnPerDollar == null ? '–' : '$' + r.returnPerDollar.toFixed(2), 'Paid back for each $1']]
          .map(([n, l]) => h('div', { class: 'tile' }, h('b', null, n), h('span', null, l)))),
      h('p', { class: 'note' }, `From the website, ${when(r.fetchedAt)}. ` + (r.spendCents ? '' : 'No spend recorded yet: record each payment in the Staff App → Finance → Expenses with this advert’s label. ') + (r.impressions ? '' : 'No platform figures yet: add them below.')))
      : h('p', { class: 'note' }, a.status === 'draft' ? 'Figures appear once it has started.' : 'No figures yet. Press “Bring the latest figures” on the list.'));
  const fig = { from: h('input', { type: 'date' }), to: h('input', { type: 'date' }), impressions: h('input', { type: 'number', min: 0 }), clicks: h('input', { type: 'number', min: 0 }) };
  const figBox = a.status !== 'draft' && isManager() ? h('section', { class: 'card' }, h('h2', null, 'Add the platform’s figures'),
    h('p', { class: 'note' }, `From ${a.platformName}'s report for this advert: how many times it was shown and clicked, and for which days. (Or import the platform’s CSV report on the list.)`),
    h('div', { class: 'two' }, field('First day', fig.from), field('Last day', fig.to), field('Times shown (impressions)', fig.impressions), field('Clicks', fig.clicks)),
    h('button', { class: 'btn', onclick: act(async () => {
      await api('POST', `/ads/${a.id}/figures`, { from: fig.from.value, to: fig.to.value, impressions: fig.impressions.value, clicks: fig.clicks.value });
      toast('Saved on the website.'); adsTab(a.id);
    }) }, 'Save')) : null;
  const copyRow = (label, text, dir) => h('div', { class: 'copyrow' }, h('div', null, h('span', { class: 'note' }, label), h('pre', { dir: dir || 'auto', translate: 'no' }, text)), copyBtn(text));
  const sheetBox = h('section', { class: 'card' }, h('h2', null, `Setup sheet: ${a.platformName}`),
    !sh.content ? h('p', { class: 'err' }, 'Choose its words (Content tab) before starting it.') : sh.content.status !== 'approved' ? h('p', { class: 'err' }, `Its words, “${sh.content.name}”, are not approved yet.`) : null,
    h('ol', { class: 'steps' }, sh.steps.map((s) => h('li', null, s))),
    copyRow('Campaign name', sh.values.campaignName),
    sh.values.keywords ? copyRow('Search words', sh.values.keywords) : null,
    sh.values.negatives ? copyRow('Words to keep out', sh.values.negatives) : null,
    sh.values.brief ? copyRow('Brief for the picture or video', sh.values.brief) : null,
    sh.words.map((w) => h('div', { class: 'langblock' }, h('h3', null, LANG_NAMES[w.lang]),
      copyRow('Link (website URL)', w.link, 'ltr'),
      w.headlines ? copyRow('Headline' + (a.platform === 'google' ? 's' : ''), w.headlines, RTL.has(w.lang) ? 'rtl' : 'ltr') : h('p', { class: 'err' }, 'No words in this language yet.'),
      w.body ? copyRow(a.platform === 'google' ? 'Descriptions' : 'Text', w.body, RTL.has(w.lang) ? 'rtl' : 'ltr') : null)),
    h('h3', null, 'Afterwards'), h('ol', { class: 'steps' }, sh.after.map((s) => h('li', null, s))));
  show(h('h1', null, a.name), form, res, figBox, sheetBox);
}

// ---------- Partners (mosques, Islamic websites, organisations) ----------
// Prints a copy of the poster on its own (everything else on the page is hidden while printing).
function printPoster(poster) {
  if (!poster) return;
  const box = h('div', { id: 'printbox' }, poster.cloneNode(true));
  document.body.append(box);
  document.body.classList.add('printing');
  const done = () => { box.remove(); document.body.classList.remove('printing'); window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  window.print();
}
async function partnersTab(openId) {
  await banner();
  const d = await api('GET', '/partners');
  if (openId === 'new' || d.partners.some((p) => p.id === openId)) return partnerDetail(d, d.partners.find((p) => p.id === openId) || null);
  const tot = (k) => d.partners.reduce((t, p) => t + ((p.results && p.results[k]) || 0), 0);
  const tile = (n, label) => h('div', { class: 'tile' }, h('b', null, n), h('span', null, label));
  show(h('h1', null, 'Partners'),
    h('p', { class: 'lead' }, 'Mosques, Islamic websites, organisations and people who tell others about us. Each partner gets its own link, a printable poster with a QR code, an optional discount code, and an optional commission. The website counts everyone who comes through them under “Partners (mosques, websites, organisations)” in Marketing results.'),
    h('div', { class: 'tiles' },
      tile(num(d.partners.filter((p) => p.status === 'active').length), 'Active partners'),
      tile(num(tot('visits')), 'Visits from partners'),
      tile(num(tot('newClients')), 'New paying clients'),
      tile(money(tot('revenueCents')), 'Paid by those clients'),
      tile(money(tot('owedCents')), 'Commission still to pay')),
    h('div', { class: 'row' },
      isManager() ? h('button', { class: 'btn', onclick: () => partnersTab('new') }, '+ New partner') : null,
      h('button', { class: 'btn light', onclick: act(async () => { await api('POST', '/ads/refresh'); toast('Figures brought from the website.'); partnersTab(); }) }, 'Bring the latest figures')),
    h('p'),
    d.partners.length ? h('section', { class: 'card scroll' }, h('table', null,
      h('thead', null, h('tr', null, ['Partner', 'Kind', 'State', 'Code', 'Visits', 'Bookings', 'New clients', 'Commission owed'].map((x, i) => h('th', { class: i > 3 ? 'num' : null }, x)))),
      h('tbody', null, d.partners.map((p) => {
        const r = p.results || {};
        return h('tr', { class: 'click', onclick: () => partnersTab(p.id) },
          h('td', null, h('b', null, p.name), h('div', { class: 'note' }, p.label)), h('td', null, p.kindName),
          h('td', null, h('span', { class: 'chip ' + (p.status === 'active' ? 'ok' : '') }, p.statusName)),
          h('td', null, p.code ? `${p.code} (${p.codePercent}%)` : '–'), h('td', { class: 'num' }, num(r.visits)), h('td', { class: 'num' }, num(r.bookings)),
          h('td', { class: 'num' }, num(r.newClients)), h('td', { class: 'num' }, p.commissionPct ? money(r.owedCents || 0) : '–'));
      })))) : h('section', { class: 'card' }, h('p', { class: 'note' }, 'No partners yet. Add the first mosque, website or organisation with “New partner”.')),
    h('p', { class: 'note' }, 'Commission is paid by you, by hand, and recorded in the Staff App → Finance → Expenses with “Where the advertising appeared”: Partners, and the partner’s label. It then shows here as paid.'));
}

async function partnerDetail(d, p) {
  const editable = isManager();
  const f = {
    name: h('input', { type: 'text', maxlength: 100, value: p ? p.name : '', placeholder: 'For example: Masjid an-Noor, Birmingham' }),
    kind: h('select', null, Object.entries(d.kinds).map(([k, n]) => h('option', { value: k, selected: p ? p.kind === k : k === 'mosque' }, n))),
    label: h('input', { type: 'text', maxlength: 40, value: p ? p.label : '', placeholder: 'partner-noor-birmingham' }),
    contactName: h('input', { type: 'text', maxlength: 100, value: p ? p.contactName : '' }),
    contactEmail: h('input', { type: 'email', maxlength: 200, value: p ? p.contactEmail : '' }),
    country: h('input', { type: 'text', maxlength: 80, value: p ? p.country : '' }),
    landing: h('select', null, Object.entries(d.landings).map(([k, l]) => h('option', { value: k, selected: p && p.landing === k }, l.name))),
    code: h('input', { type: 'text', maxlength: 24, value: p && p.code ? p.code : '', placeholder: 'optional, for example NOOR10' }),
    codePercent: h('input', { type: 'number', min: 1, max: 50, value: p && p.codePercent ? p.codePercent : '' }),
    codeEnds: h('input', { type: 'date', value: p && p.codeEnds ? p.codeEnds : '' }),
    commission: h('input', { type: 'number', min: 0, max: 30, value: p && p.commissionPct ? p.commissionPct : '' }),
    content: h('select', null, h('option', { value: '' }, '— none: the poster shows only the QR code, link and code —'),
      d.posts.map((c) => h('option', { value: c.id, selected: p && p.contentId === c.id }, `${c.name} (${c.status === 'approved' ? 'approved' : 'not approved yet'}; ${c.languages.join(', ')})`))),
    notes: h('textarea', { class: 'short', rows: 3, maxlength: 1000 }, p ? p.notes : ''),
  };
  const langs = h('div', { class: 'checks' }, d.languages.map((l) => h('label', null, h('input', { type: 'checkbox', value: l, checked: p ? p.languages.includes(l) : l === 'en' }), LANG_NAMES[l])));
  const chosen = () => [...langs.querySelectorAll('input:checked')].map((x) => x.value);
  f.name.addEventListener('input', () => { if (!p && !f.label.dataset.touched) f.label.value = ('partner-' + f.name.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')).slice(0, 40); });
  f.label.addEventListener('input', () => { f.label.dataset.touched = '1'; });
  if (!editable) for (const x of Object.values(f)) x.disabled = true;
  const save = act(async () => {
    const r = await api('POST', '/partners', { id: p && p.id, name: f.name.value, kind: f.kind.value, label: f.label.value, contactName: f.contactName.value,
      contactEmail: f.contactEmail.value, country: f.country.value, languages: chosen(), landing: f.landing.value, code: f.code.value, codePercent: f.codePercent.value,
      codeEnds: f.codeEnds.value, commissionPct: f.commission.value, contentId: f.content.value || null, notes: f.notes.value });
    toast('Saved.'); partnersTab(r.partner.id);
  });
  const form = h('section', { class: 'card' },
    h('h2', null, p ? 'The partner' : 'New partner'),
    p ? h('div', { class: 'row' }, h('span', { class: 'chip ' + (p.status === 'active' ? 'ok' : '') }, p.statusName), h('span', { class: 'note' }, 'since ' + dayLabel(p.since))) : null,
    h('div', { class: 'two' }, field('Name', f.name), field('Kind', f.kind),
      field('Label', f.label, 'the website counts the partner by it; it cannot change once people have come through the link'), field('Country', f.country),
      field('Contact person', f.contactName, 'optional'), field('Contact email', f.contactEmail, 'optional; only for you')),
    h('label', { class: 'f' }, h('span', null, 'Languages', h('small', null, ' · one link and one poster for each')), langs),
    h('div', { class: 'two' }, field('Visitors arrive at', f.landing), field('Poster words', f.content, 'a post from the Content tab; approved words only are printed'),
      field('Discount code', f.code, 'optional; works on the website while the partner is active'), field('Discount, %', f.codePercent),
      field('Code ends', f.codeEnds, 'optional'), field('Commission, %', f.commission, 'optional, 1 to 30; of what the new clients they bring pay')),
    field('Notes', f.notes, 'only for you: what was agreed, when to call...'),
    h('div', { class: 'row' },
      editable ? h('button', { class: 'btn', onclick: save }, 'Save') : null,
      h('button', { class: 'btn light', onclick: () => partnersTab() }, 'Back to the list'),
      p ? h('button', { class: 'btn light', onclick: () => lettersTab('new', { id: p.id, name: p.name, contactName: p.contactName, contactEmail: p.contactEmail, languages: p.languages }) }, 'Write an official letter') : null,
      h('span', { class: 'spacer' }),
      p && editable ? h('button', { class: 'btn light', onclick: act(async () => {
        const to = p.status === 'active' ? 'ended' : 'active';
        if (to === 'ended' && !confirm('End this partnership? Its discount code stops working on the website; visits through its link are still counted.')) return;
        await api('POST', `/partners/${p.id}/status`, { status: to }); toast('Done.'); partnersTab(p.id);
      }) }, p.status === 'active' ? 'End the partnership' : 'Make it active again') : null,
      p && editable && !(p.results && (p.results.visits || p.results.bookings)) ? h('button', { class: 'btn danger', onclick: act(async () => {
        if (!confirm('Delete this partner?')) return; await api('DELETE', `/partners/${p.id}`); partnersTab();
      }) }, 'Delete') : null));
  if (!p) return show(h('h1', null, 'Partners'), form);

  const r = p.results;
  const res = h('section', { class: 'card' }, h('h2', null, 'What they brought'),
    r ? h('div', null,
      h('div', { class: 'tiles' },
        [[num(r.visits), 'Visits counted by the website'], [num(r.bookings), 'Bookings'], [num(r.newClients), 'New paying clients'], [money(r.revenueCents), 'Paid by those clients']]
          .concat(p.commissionPct ? [[money(r.earnedCents), `Commission earned (${p.commissionPct}%)`], [money(r.paidCents), 'Commission paid (Finance)'], [money(r.owedCents), 'Still to pay']] : [])
          .map(([n, l]) => h('div', { class: 'tile' }, h('b', null, n), h('span', null, l)))),
      h('p', { class: 'note' }, `From the website, ${when(r.fetchedAt)}, since ${dayLabel(p.since)}.`))
      : h('p', { class: 'note' }, 'No figures yet. Share the link or put up the poster, then press “Bring the latest figures” on the list.'));
  const copyRow = (label, text, dir) => h('div', { class: 'copyrow' }, h('div', null, h('span', { class: 'note' }, label), h('pre', { dir: dir || 'auto', translate: 'no' }, text)), copyBtn(text));
  const links = h('section', { class: 'card' }, h('h2', null, 'Links to give them'),
    h('p', { class: 'note' }, 'For a website or a social media page, send them the link in their language. Anyone who opens it is counted for this partner' + (p.code ? ', and the discount code is filled in for them.' : '.')),
    p.links.map((l) => copyRow(LANG_NAMES[l.lang], l.url, 'ltr')),
    p.code ? copyRow('Discount code (to say aloud, for example after a talk)', p.code, 'ltr') : null);

  const sum = await api('GET', `/partners/${p.id}/summary`);
  const report = h('section', { class: 'card' }, h('h2', null, 'A short report to send them'),
    h('p', { class: 'note' }, 'Only counts and money; no client names. Copy it into an email or a message.'),
    copyRow('English', sum.en, 'ltr'), copyRow('العربية', sum.ar, 'rtl'));

  const posterBox = h('div');
  const langPick = h('select', null, p.languages.map((l) => h('option', { value: l }, LANG_NAMES[l])));
  const drawPoster = act(async () => {
    const x = await api('GET', `/partners/${p.id}/poster?lang=${langPick.value}`);
    const hd = x.head || { taglines: {} };
    const sheet = h('div', { class: 'poster', dir: x.dir, lang: x.lang, translate: 'no' },
      h('div', { class: 'phead', dir: 'ltr' },
        h('div', null, h('b', null, 'Al-Ziyarah'), hd.taglines.en ? h('small', null, hd.taglines.en) : null),
        h('img', { src: 'brand/logo.svg', alt: '' }),
        h('div', { class: 'ar', lang: 'ar', dir: 'rtl' }, h('b', null, 'الزيارة'), hd.taglines.ar ? h('small', null, hd.taglines.ar) : null)),
      x.title ? h('h2', null, x.title) : null,
      x.body ? h('p', { class: 'pbody' }, x.body) : null,
      h('img', { class: 'qr', src: x.qr, alt: 'QR code for ' + x.url, width: 260, height: 260 }),
      h('p', { class: 'plink', dir: 'ltr' }, x.url.replace(/^https?:\/\//, '')),
      x.code ? h('p', { class: 'pcode', dir: 'ltr' }, x.code) : null,
      h('div', { class: 'pfoot', dir: 'ltr' }, [hd.name, hd.reg ? 'C.R. ' + hd.reg : '', hd.email, hd.web].filter(Boolean).join(' · ') || 'Al-Ziyarah · الزيارة'));
    posterBox.replaceChildren(...[x.problem ? h('p', { class: 'err' }, x.problem) : null, sheet].filter(Boolean));
  });
  langPick.addEventListener('change', drawPoster);
  const poster = h('section', { class: 'card' }, h('h2', null, 'Poster with a QR code'),
    h('p', { class: 'note' }, 'For a mosque or a centre’s notice board. People scan the code with their phone camera and arrive on the website, counted for this partner. Print it on A4, or save it as PDF from the print window.'),
    h('div', { class: 'row' }, field('Language', langPick), h('span', { class: 'spacer' }), h('button', { class: 'btn', onclick: () => printPoster(posterBox.querySelector('.poster')) }, 'Print the poster')),
    posterBox);
  show(h('h1', null, p.name), form, res, links, poster, report);
  drawPoster();
}

// ---------- Our pages (the business's own pages on social platforms, run by hand there) ----------
async function pagesTab(openId) {
  await banner();
  const d = await api('GET', '/pages');
  if (openId === 'new') return pageDetail(d, null);
  if (openId) return pageDetail(d, (await api('GET', `/pages/${openId}`)).page);
  const tot = (k) => d.pages.reduce((t, p) => t + ((p.results && p.results[k]) || 0), 0);
  const tile = (n, label) => h('div', { class: 'tile' }, h('b', null, n), h('span', null, label));
  show(h('h1', null, 'Our pages'),
    h('p', { class: 'lead' }, 'Your own pages on Instagram, Facebook, TikTok, YouTube, X and others. You post on them yourself, in each app; this system never signs in to them. What it does: gives each page its own link for its profile, and each post its own link if you want, so the website counts the visits, bookings and new clients each page brings. Without these links, many apps hide where a visitor came from.'),
    h('div', { class: 'tiles' },
      tile(num(d.pages.filter((p) => p.status === 'active').length), 'Active pages'),
      tile(num(tot('visits')), 'Visits from our pages'),
      tile(num(tot('bookings')), 'Bookings'),
      tile(num(tot('newClients')), 'New paying clients')),
    h('div', { class: 'row' },
      isManager() ? h('button', { class: 'btn', onclick: () => pagesTab('new') }, '+ Add a page') : null,
      h('button', { class: 'btn light', onclick: act(async () => { await api('POST', '/ads/refresh'); toast('Figures brought from the website.'); pagesTab(); }) }, 'Bring the latest figures')),
    h('p'),
    d.pages.length ? h('section', { class: 'card scroll' }, h('table', null,
      h('thead', null, h('tr', null, ['Page', 'Platform', 'Language', 'Last post', 'Visits', 'Bookings', 'New clients'].map((x, i) => h('th', { class: i > 3 ? 'num' : null }, x)))),
      h('tbody', null, d.pages.map((p) => h('tr', { class: 'click', onclick: () => pagesTab(p.id) },
        h('td', null, h('b', null, p.name), ' ', p.status === 'closed' ? h('span', { class: 'chip' }, 'Closed') : null, h('div', { class: 'note' }, p.label)),
        h('td', null, p.platformName), h('td', null, LANG_NAMES[p.language] || p.language),
        h('td', null, p.lastPost ? dayLabel(p.lastPost) : '–', h('div', { class: 'note' }, `${num(p.postCount)} post${p.postCount === 1 ? '' : 's'} recorded`)),
        h('td', { class: 'num' }, num(p.results.visits)), h('td', { class: 'num' }, num(p.results.bookings)), h('td', { class: 'num' }, num(p.results.newClients))))))) :
      h('section', { class: 'card' }, h('p', { class: 'note' }, 'No pages yet. Add each page you have, for example “Instagram, Arabic” and “Instagram, English”. One page per language works best: people follow pages in their own language.')),
    h('p', { class: 'note' }, 'Adverts you pay for on these platforms go in the Ads tab, not here. These figures show under each platform’s name (Instagram, Facebook...) in Marketing results on the website.'));
}

async function pageDetail(d, p) {
  const editable = isManager();
  const f = {
    name: h('input', { type: 'text', maxlength: 100, value: p ? p.name : '', placeholder: 'For example: Instagram, Arabic' }),
    platform: h('select', { disabled: !!p }, Object.entries(d.platforms).map(([k, n]) => h('option', { value: k, selected: p ? p.platform === k : k === 'instagram' }, n))),
    language: h('select', { disabled: !!p }, d.languages.map((l) => h('option', { value: l, selected: p ? p.language === l : l === 'ar' }, LANG_NAMES[l]))),
    address: h('input', { type: 'url', maxlength: 300, value: p ? p.address : '', placeholder: 'https://www.instagram.com/yourname', dir: 'ltr' }),
    status: h('select', null, [['active', 'Active'], ['closed', 'Closed (no longer used)']].map(([k, n]) => h('option', { value: k, selected: p ? p.status === k : k === 'active' }, n))),
    notes: h('textarea', { class: 'short', rows: 3, maxlength: 1000 }, p ? p.notes : ''),
  };
  if (!editable) for (const x of Object.values(f)) x.disabled = true;
  const save = act(async () => {
    const r = await api('POST', '/pages', { id: p && p.id, name: f.name.value, platform: f.platform.value, language: f.language.value, address: f.address.value, status: f.status.value, notes: f.notes.value });
    toast('Saved.'); pagesTab(r.page.id);
  });
  const form = h('section', { class: 'card' },
    h('h2', null, p ? 'The page' : 'Add a page'),
    h('div', { class: 'two' }, field('Name', f.name, 'only for you'), field('State', f.status),
      field('Platform', f.platform, p ? 'cannot change; its link is in use' : null), field('Language of the page', f.language, p ? 'cannot change; its link is in use' : 'the website opens in this language')),
    field('The page’s address', f.address, 'optional; so you can open it from here'),
    field('Notes', f.notes, 'only for you: who has the password, what to post, how often...'),
    h('div', { class: 'row' },
      editable ? h('button', { class: 'btn', onclick: save }, 'Save') : null,
      h('button', { class: 'btn light', onclick: () => pagesTab() }, 'Back to the list'),
      h('span', { class: 'spacer' }),
      p && p.address ? h('a', { class: 'btn light', href: p.address, target: '_blank', rel: 'noopener' }, 'Open the page ↗') : null,
      p && editable && !p.posts.length && !p.results.visits && !p.results.bookings ? h('button', { class: 'btn danger', onclick: act(async () => {
        if (!confirm('Delete this page from the list? (The page itself on ' + p.platformName + ' is not touched.)')) return; await api('DELETE', `/pages/${p.id}`); pagesTab();
      }) }, 'Delete') : null));
  if (!p) return show(h('h1', null, 'Our pages'), form,
    h('p', { class: 'note' }, 'After saving you get the link to put on the page’s profile, and step-by-step where to put it.'));

  const copyRow = (label, text) => h('div', { class: 'copyrow' }, h('div', null, h('span', { class: 'note' }, label), h('pre', { dir: 'ltr', translate: 'no' }, text)), copyBtn(text));
  const r = p.results;
  const res = h('section', { class: 'card' }, h('h2', null, 'What this page brought'),
    h('div', { class: 'tiles' }, [[num(r.visits), 'Visits counted by the website'], [num(r.bookings), 'Bookings'], [num(r.newClients), 'New paying clients'], [money(r.revenueCents), 'Paid by those clients']]
      .map(([n, l]) => h('div', { class: 'tile' }, h('b', null, n), h('span', null, l)))),
    h('p', { class: 'note' }, r.fetchedAt ? `From the website, ${when(r.fetchedAt)}: the profile link and every post’s own link together.` : 'No figures yet. Put the link on the profile, then press “Bring the latest figures” on the list.'));
  const link = h('section', { class: 'card' }, h('h2', null, 'The link for the profile'),
    copyRow('Put this link on the page’s profile (the one website link the page has)', p.link),
    h('p', null, h('b', null, 'Where to put it: '), p.where),
    h('p', { class: 'note' }, 'Use only this link on this page, not the plain website address, or the visits are not counted for the page.'));

  // Posts: recorded when published. Both the manager and the reviewer may record them.
  const today = new Date().toISOString().slice(0, 10);
  const pf = {
    postedOn: h('input', { type: 'date', value: today, max: today }),
    content: h('select', null, h('option', { value: '' }, '— not from the Content tab —'),
      d.posts.filter((c) => c.languages.includes(p.language)).map((c) => h('option', { value: c.id }, c.name))),
    url: h('input', { type: 'url', maxlength: 400, placeholder: 'https://… (the post’s own address, optional)', dir: 'ltr' }),
    note: h('input', { type: 'text', maxlength: 300, placeholder: 'optional, for example “Friday reminder video”' }),
    ownLink: h('input', { type: 'checkbox' }),
  };
  const addPost = h('div', null,
    h('div', { class: 'two' }, field('Posted on', pf.postedOn), field('Words used', pf.content, 'approved posts from the Content tab, in this page’s language'),
      field('Address of the post', pf.url), field('Note', pf.note)),
    h('label', { class: 'checks f' }, pf.ownLink, ' Give this post its own link (to count it apart from the profile; for a Facebook, X, Telegram or YouTube post where a link can be pasted, or an Instagram story link)'),
    h('button', { class: 'btn', onclick: act(async () => {
      const x = await api('POST', `/pages/${p.id}/posts`, { postedOn: pf.postedOn.value, contentId: pf.content.value || null, url: pf.url.value, note: pf.note.value, ownLink: pf.ownLink.checked });
      toast('Post recorded.'); pageDetail(d, x.page);
    }) }, 'Record the post'));
  const posts = h('section', { class: 'card' }, h('h2', null, 'Posts'),
    h('p', { class: 'note' }, 'Record each post after you publish it. Then you can see how often the page posts, and which posts brought visitors.'),
    addPost,
    p.posts.length ? h('div', { class: 'scroll' }, h('table', null,
      h('thead', null, h('tr', null, ['Day', 'Post', 'Its own link', 'Visits', 'Bookings', ''].map((x, i) => h('th', { class: i > 2 && i < 5 ? 'num' : null }, x)))),
      h('tbody', null, p.posts.map((x) => h('tr', null,
        h('td', null, dayLabel(x.postedOn)),
        h('td', null, x.contentName || x.note || '–', x.contentName && x.note ? h('div', { class: 'note' }, x.note) : null,
          x.url ? h('div', null, h('a', { href: x.url, target: '_blank', rel: 'noopener' }, 'Open ↗')) : null),
        h('td', null, x.link ? h('div', { class: 'row' }, h('code', { dir: 'ltr' }, x.label), copyBtn(x.link)) : h('span', { class: 'note' }, 'counted with the profile')),
        h('td', { class: 'num' }, x.results ? num(x.results.visits) : '–'), h('td', { class: 'num' }, x.results ? num(x.results.bookings) : '–'),
        h('td', null, x.results && (x.results.visits || x.results.bookings) ? null : h('button', { class: 'btn light small', onclick: act(async () => {
          if (!confirm('Remove this post from the list?')) return; pageDetail(d, (await api('DELETE', `/pages/${p.id}/posts/${x.id}`)).page);
        }) }, 'Remove'))))))) : h('p', { class: 'note' }, 'No posts recorded yet.'));
  show(h('h1', null, p.name, ' ', h('span', { class: 'chip ' + (p.status === 'active' ? 'ok' : '') }, p.statusName)), form, link, res, posts);
}

// ---------- Letters: official letters on the website's letterhead (kept in the website's one register) ----------
async function lettersTab(openId, forPartner) {
  await banner();
  let d;
  try { d = await api('GET', '/letters'); } catch (e) { return linkProblem('Letters', e); }
  if (openId === 'new') return letterForm(d, null, forPartner || null);
  const open = openId ? d.letters.find((l) => l.id === openId) : null;
  if (open) return letterForm(d, open);
  show(h('h1', null, 'Letters'),
    h('p', { class: 'lead' }, 'Official letters to partners, mosques and organisations. They are printed on the website’s letterhead, numbered in the website’s one register of letters (AZ-year-0001…), and sent by the website’s email. The Staff App lists them too, marked “from the Marketing System”.'),
    d.missing && d.missing.length ? h('p', { class: 'err' }, `Letters cannot be issued yet: the business’s ${d.missing.join(', ')} ${d.missing.length === 1 ? 'is' : 'are'} not set on the website’s server. Drafts can be written now.`) : null,
    h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => lettersTab('new') }, '+ New letter')),
    h('p'),
    d.letters.length ? h('section', { class: 'card scroll' }, h('table', null,
      h('thead', null, h('tr', null, ['Number', 'Date', 'To', 'Subject', 'State'].map((x) => h('th', null, x)))),
      h('tbody', null, d.letters.map((l) => h('tr', { class: 'click', onclick: () => lettersTab(l.id) },
        h('td', null, h('b', null, l.number || 'Draft')), h('td', null, dayLabel((l.issuedAt || l.createdAt).slice(0, 10))),
        h('td', { dir: 'auto' }, l.toName, l.toOrg ? h('div', { class: 'note' }, l.toOrg) : null), h('td', { dir: 'auto' }, l.subject),
        h('td', null, h('span', { class: 'chip ' + (l.status === 'issued' ? 'ok' : '') }, l.status === 'draft' ? 'Draft' : l.emailedAt ? 'Issued, emailed' : 'Issued'))))))) 
      : h('section', { class: 'card' }, h('p', { class: 'note' }, 'No letters yet. A partner’s page has a button to write to them.')));
}

function letterForm(d, l, partner) {
  if (l && l.status === 'issued') {
    return show(h('h1', null, 'Letter ' + l.number),
      h('section', { class: 'card' },
        h('p', { class: 'note' }, `Issued ${dayLabel(l.issuedAt.slice(0, 10))}${l.emailedAt ? ' and sent by email' : ''}. An issued letter is kept as it is; to correct it, write a new letter that replaces ${l.number}.`),
        h('p', null, h('b', { dir: 'auto' }, l.toName), l.toEmail ? ' · ' + l.toEmail : ''), h('p', { dir: 'auto' }, h('b', null, l.subject)),
        h('div', { class: 'row' }, h('a', { class: 'btn', href: 'letters/' + l.id, target: '_blank', rel: 'noopener' }, 'Open on the letterhead ↗'),
          copyBtn(l.link, 'Copy the link for them'), h('button', { class: 'btn light', onclick: () => lettersTab() }, 'Back to the list'))));
  }
  const p = partner || null;
  const v = l || { lang: p && p.languages && p.languages[0] === 'ar' ? 'ar' : 'en', toName: p ? (p.contactName || p.name) : '', toOrg: p && p.contactName ? p.name : '',
    toAddress: '', toEmail: p ? p.contactEmail || '' : '', subject: '', body: '', signerName: me && me.name || '', signerTitle: 'Marketing' };
  const f = {
    lang: h('select', null, [['en', 'English'], ['ar', 'Arabic (right to left)']].map(([k, n]) => h('option', { value: k, selected: v.lang === k }, n))),
    partner: h('select', null, h('option', { value: '' }, '— not a partner —'), d.partners.map((x) => h('option', { value: x.id }, x.name))),
    toName: h('input', { type: 'text', maxlength: 120, value: v.toName, dir: 'auto', placeholder: 'for example: Imam Yusuf' }),
    toOrg: h('input', { type: 'text', maxlength: 120, value: v.toOrg, dir: 'auto', placeholder: 'for example: Masjid an-Noor' }),
    toAddress: h('textarea', { class: 'short', rows: 3, maxlength: 400, dir: 'auto' }, v.toAddress),
    toEmail: h('input', { type: 'email', maxlength: 200, value: v.toEmail }),
    subject: h('input', { type: 'text', maxlength: 200, value: v.subject, dir: 'auto' }),
    body: h('textarea', { rows: 14, maxlength: 20000, dir: 'auto', placeholder: 'Leave an empty line between paragraphs. Start with the greeting and end with the closing words; the signature is added below.' }, v.body),
    signerName: h('input', { type: 'text', maxlength: 120, value: v.signerName, dir: 'auto' }),
    signerTitle: h('input', { type: 'text', maxlength: 120, value: v.signerTitle, dir: 'auto' }),
  };
  f.partner.addEventListener('change', () => {
    const x = d.partners.find((q) => String(q.id) === f.partner.value);
    if (!x) return;
    f.toName.value = x.contactName || x.name; f.toOrg.value = x.contactName ? x.name : ''; f.toEmail.value = x.contactEmail || '';
  });
  let id = l ? l.id : null;
  const save = async () => {
    const r = await api('POST', '/letters', { id, lang: f.lang.value, toName: f.toName.value, toOrg: f.toOrg.value, toAddress: f.toAddress.value, toEmail: f.toEmail.value,
      subject: f.subject.value, body: f.body.value, signerName: f.signerName.value, signerTitle: f.signerTitle.value });
    id = r.letter.id;
    return r.letter;
  };
  const issue = (send) => act(async () => {
    const x = await save();
    if (!confirm(send ? `Issue this letter and send it by email to ${x.toEmail || '(no email)'}? It gets its number and cannot be changed afterwards.` : 'Issue this letter? It gets its number and cannot be changed afterwards.')) { toast('Saved as a draft.'); return; }
    const r = await api('POST', `/letters/${x.id}/issue`, { send });
    toast(`Letter ${r.letter.number} issued.`); lettersTab(r.letter.id);
  });
  show(h('h1', null, l ? 'Draft letter' : 'New letter'),
    h('section', { class: 'card' },
      h('div', { class: 'two' }, field('Language of the letter', f.lang), field('Partner', f.partner, 'fills in the name and email'),
        field('To (name)', f.toName), field('Organisation', f.toOrg, 'optional'),
        field('Postal address', f.toAddress, 'optional; printed on the letter and its envelope'), field('Email', f.toEmail, 'to send it by email')),
      field('Subject', f.subject), field('The letter', f.body),
      h('div', { class: 'two' }, field('Signed by', f.signerName), field('Job title', f.signerTitle)),
      h('div', { class: 'row' },
        h('button', { class: 'btn light', onclick: act(async () => { await save(); toast('Draft saved.'); }) }, 'Save draft'),
        h('button', { class: 'btn light', onclick: act(async () => { const w = window.open('about:blank', '_blank'); try { const x = await save(); if (w) w.location = 'letters/' + x.id; } catch (e) { if (w) w.close(); throw e; } }) }, 'Save and see it on the letterhead ↗'),
        h('span', { class: 'spacer' }),
        l ? h('button', { class: 'btn danger', onclick: act(async () => { if (!confirm('Delete this draft?')) return; await api('DELETE', `/letters/${l.id}`); lettersTab(); }) }, 'Delete draft') : null),
      isManager() ? h('div', { class: 'row' },
        h('button', { class: 'btn', onclick: issue(true) }, 'Issue and send by email'),
        h('button', { class: 'btn light', onclick: issue(false) }, 'Issue to print only'),
        h('button', { class: 'btn light', onclick: () => lettersTab() }, 'Back to the list'))
        : h('p', { class: 'note' }, 'Only the Marketing Manager can issue a letter. Save it as a draft and tell them.'),
      h('p', { class: 'note' }, 'Issuing gives the letter its number and keeps it as it is from then on.')));
}

// ---------- Invitations (the website makes the codes and sends the thank-you emails) ----------
const linkProblem = (title, e) => show(h('h1', null, title), h('section', { class: 'card' }, h('p', { class: 'err' }, 'The website could not be asked: ' + e.message),
  h('p', { class: 'note' }, 'This page is read live from the website through the Link. Check SITE_URL and LINK_KEY in Settings.')));
async function invitationsTab() {
  await banner();
  let f;
  try { f = await api('GET', '/referrals'); } catch (e) { return linkProblem('Invitations', e); }
  const r = f.rules;
  const on = h('input', { type: 'checkbox', checked: r.enabled });
  const friend = h('input', { type: 'number', min: 1, max: 50, value: r.friendPercent });
  const referrer = h('input', { type: 'number', min: 0, max: 50, value: r.referrerPercent });
  const days = h('input', { type: 'number', min: 7, max: 365, value: r.rewardDays });
  const tile = (n, label) => h('div', { class: 'tile' }, h('b', null, num(n)), h('span', null, label));
  show(h('h1', null, 'Invitations'),
    h('p', { class: 'lead' }, 'Each client has their own invitation link in My account on the website. Someone new who books with it gets a discount; when they pay, the client who invited them receives a thank-you code by email. The website makes the codes, checks them and sends those emails. Here you switch it on and choose the amounts.'),
    h('div', { class: 'tiles' },
      tile(f.clientsWithLink, 'Clients who have opened their link'),
      tile(f.paidBookings, 'Paid bookings from invitations'),
      tile(f.inviters, 'Clients who brought someone'),
      tile(f.rewardsSent, 'Thank-you codes sent'),
      tile(f.rewardsUsed, 'Thank-you codes used')),
    h('section', { class: 'card' }, h('h2', null, 'Rules'),
      h('label', { class: 'checks f' }, on, ' Invitations are switched on'),
      h('div', { class: 'two' },
        field('Discount for the new client, %', friend, 'on their first booking, 1 to 50'),
        field('Thank-you code for the client who invited, %', referrer, '0 = no thank-you code'),
        field('The thank-you code can be used for (days)', days, '7 to 365')),
      isManager() ? h('button', { class: 'btn', onclick: act(async () => {
        await api('PUT', '/referrals', { enabled: on.checked, friendPercent: Number(friend.value), referrerPercent: Number(referrer.value), rewardDays: Number(days.value) });
        toast('Saved on the website.'); invitationsTab();
      }) }, 'Save') : h('p', { class: 'note' }, 'Only the Marketing Manager can change these.'),
      h('p', { class: 'note' }, 'Invitations are only for people with no paid booking yet, and a client cannot use their own link. Bookings made this way count under "Invited by a client" in Marketing results. To remind clients of their link, switch on the series "Ask clients to invite family and friends".')));
}

// ---------- Reviews (read live from the website, never kept here) ----------
async function reviewsTab(status = 'pending') {
  await banner();
  let r;
  try { r = await api('GET', '/reviews?status=' + status); } catch (e) { return linkProblem('Reviews', e); }
  const NAMES = { pending: 'Waiting for you', approved: 'Shown on the website', hidden: 'Hidden' };
  const filter = h('div', { class: 'checks revfilter' }, Object.keys(NAMES).map((k) => h('button', { class: 'btn ' + (k === status ? '' : 'light'), onclick: () => reviewsTab(k) }, `${NAMES[k]} (${num(r.counts[k] || 0)})`)));
  const card = (x) => h('section', { class: 'card' },
    h('p', null, h('b', { class: 'stars' }, '★'.repeat(x.rating) + '☆'.repeat(5 - x.rating)), ' · ', x.name || 'No name', x.country ? ' · ' + x.country : '', ' · ', h('bdi', null, LANG_NAMES[x.language] || x.language), ' · ', when(x.updatedAt)),
    h('blockquote', { dir: 'auto', translate: 'no' }, x.text),
    isManager() ? h('div', { class: 'checks' },
      x.status !== 'approved' ? h('button', { class: 'btn', onclick: act(async () => { await api('POST', '/reviews/' + x.id, { status: 'approved' }); toast('It is now shown on the website.'); reviewsTab(status); }) }, 'Show on the website') : null,
      x.status !== 'hidden' ? h('button', { class: 'btn light', onclick: act(async () => { await api('POST', '/reviews/' + x.id, { status: 'hidden' }); toast('Hidden.'); reviewsTab(status); }) }, 'Hide') : null) : null);
  show(h('h1', null, 'Reviews'),
    h('p', { class: 'lead' }, 'Reviews of 4 or 5 stars whose writers agreed to have them shown. Once you choose "Show on the website", a review appears on the home page with the name and country you see here (up to 6, those in the visitor\'s language first). Never change a review\'s words or invent one: show it as written, or hide it.'),
    filter,
    r.reviews.length ? r.reviews.map(card) : h('section', { class: 'card' }, h('p', { class: 'note' }, 'None here.')),
    h('p', { class: 'note' }, 'Lower ratings and reviews the client kept private never come here: low ones go to the Client Section on the website, so the team contacts the client. To ask clients for a review, switch on the series "Ask for a review".'));
}

// ---------- start ----------
api('GET', '/me').then((r) => { me = r.user; staffUrl = r.staffUrl; start(); }).catch(() => {});
