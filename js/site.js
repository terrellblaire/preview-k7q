// Client website: plans, booking with a live quote, and booking lookup.
(async () => {
  const { $, esc, money, fmtDate, api, showMsg, fieldOk, fieldMsg, t, tn, th, here, I } = window.AZ;
  const form = $('#bookForm');
  let cat;
  try {
    cat = await api('GET', '/api/catalog');
  } catch (e) {
    showMsg($('#bookMsg'), t('service_down'), 'err');
    return;
  }
  // Prices are in US dollars; they are shown in the visitor's currency (about), and charged in cat.chargeCurrency.
  const rates = cat.fx?.rates || null;
  let shown = window.AZCurrency.get(rates);
  const usd = (cents) => money(cents, 'USD');
  // An amount in the visitor's currency, rounded to whole units above 100 so it reads easily.
  function local(usdCents) {
    if (shown === 'USD' || !rates) return usd(usdCents);
    const v = (usdCents / 100) * rates[shown];
    const opts = { style: 'currency', currency: shown };
    if (v >= 100) Object.assign(opts, { maximumFractionDigits: 0, minimumFractionDigits: 0 });
    return new Intl.NumberFormat(`${I.locale}-u-nu-latn`, opts).format(v);
  }
  const approx = (usdCents) => { if (shown === 'USD' || !rates) return ''; const s = usd(usdCents); return s.startsWith('$') ? 'US' + s : s; };
  const charged = (q) => money(q.priceCents, q.currency);
  // The one package (src/catalog.js), chosen in three short steps (src/plancards.js); the booking form follows them.
  const tr = I.catalog || {};
  const pack = cat.plans[0];
  Object.assign(pack, tr.plans?.[pack.id] || {});
  const sched = (id) => cat.schedules.find((s) => s.id === id);
  const schedName = (s) => tr.schedules?.[s.id] || s.name;
  const unitCents = (mode) => (mode === 'private' ? pack.privateCents : pack.priceCents);
  const totalCents = (unit, n, s) => Math.round((unit * n * (100 - s.discountPct)) / 100);
  const chosen = (name) => document.querySelector(`input[name=${name}]:checked`)?.value;
  const day = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  const lastDay = day(cat.today, 365);
  const picked = new Set(); // days picked on the calendar
  // The answers so far (empty until given), the first day, how many days or Friday nights, and the step that is open.
  const pk = { mode: '', how: '', start: day(cat.today, 1), daily: cat.groupMin, fri: cat.groupMin, step: 0, weeks: 0 };
  // What is chosen now, as the server wants it, with the number of visits. Before any answer: a month in a group.
  function choice() {
    const how = pk.how || 'month', fri = how === 'custom' && chosen('customKind') !== 'days', c = { planId: pack.id, mode: pk.mode || 'group', startDate: pk.start };
    if (how === 'month') return { ...c, how, scheduleId: $('#renewPick').checked ? 'daily-monthly' : 'daily-30', visits: sched('daily-30').count };
    if (how === 'custom' && !fri) return { ...c, how, scheduleId: 'days', dates: [...picked].sort(), startDate: [...picked].sort()[0] || '', visits: picked.size };
    const count = pk[fri ? 'fri' : 'daily'];
    return { ...c, how: fri ? 'fri' : how, scheduleId: fri ? 'fri-n' : 'daily-n', count, visits: Number.isInteger(count) && count > 0 ? count : 0 };
  }
  // Individual visits have a limited number of places each day (the team's capacity): the days a choice covers that are full.
  const fullDays = new Set(cat.individualFull.days);
  function daysOf(c, from = c.startDate) {
    if (c.scheduleId === 'days') return c.dates;
    const weekly = c.scheduleId === 'fri-n', first = weekly ? day(from, (4 - new Date(from + 'T00:00:00Z').getUTCDay() + 7) % 7) : from;
    return Array.from({ length: c.visits }, (_, i) => day(first, i * (weekly ? 7 : 1)));
  }
  function noPlace(c) {
    if (c.mode !== 'private') return '';
    if (cat.individualFull.closed) return t('ind_closed');
    const full = daysOf(c).filter((d) => fullDays.has(d));
    if (!full.length) return '';
    const said = t('ind_full', { dates: full.slice(0, 3).map(fmtDate).join(' · ') + (full.length > 3 ? ' …' : '') });
    if (c.scheduleId === 'days') return said;
    let from = c.startDate;
    for (let i = 0; i < 366; i++, from = day(from, 1)) if (from <= lastDay && !daysOf(c, from).some((d) => fullDays.has(d))) return `${said} ${t('ind_next', { date: fmtDate(from) })}`;
    return said;
  }
  // What is missing or not possible in the choice, in the page's language; empty when it can be booked.
  function problem(c) {
    const E = I.fieldErrors;
    if (c.scheduleId === 'days' && !c.visits) return E.days;
    if (!c.startDate) return E.startDate;
    if (!c.visits || c.visits > (sched(c.scheduleId).max || c.visits)) return c.scheduleId === 'days' ? E.daysMax : E.count;
    if (sched(c.scheduleId).max && c.mode === 'group' && c.visits < cat.groupMin) return E.groupMin;
    return noPlace(c);
  }
  // The same markup as optPrice in src/plancards.js: what a choice costs, beside it.
  function optPrice(mode, how) {
    const unit = unitCents(mode), s = sched('daily-30'), full = totalCents(unit, s.count, s);
    const each = (cents) => `<b>${esc(local(cents))} <i>${th('per_visit')}</i></b>`, all = (n, cents) => `<small>${esc(tn('n_visits', n))} · ${esc(local(cents))}</small>`;
    if (how === 'month') return each(Math.round(full / s.count)) + all(s.count, full);
    return each(unit) + (how && mode === 'group' ? all(cat.groupMin, unit * cat.groupMin) : '');
  }
  // The price of one visit in large figures, and always, right under it in bold, what all the visits cost together.
  function priceHtml(c) {
    const s = sched(c.scheduleId), unit = unitCents(c.mode), n = c.visits;
    const each = (cents, off = '') => `<div class="pricerow"><b class="price">${esc(local(cents))}</b><span>${th('per_visit')}</span>${off}</div>`;
    // Too few days picked for a group: no total, since it cannot be booked.
    if (!n || (c.how === 'custom' && c.mode === 'group' && n < cat.groupMin)) return each(unit);
    const total = totalCents(unit, n, s), saved = unit * n - total;
    return each(Math.round(total / n), saved > 0 ? `<span class="off">${esc(t('you_save', { price: local(saved) }))}</span>` : '')
      + `<p class="per"><b>${esc(s.renews ? t('price_a_month', { price: local(total) }) : t('pk_total', { price: local(total) }))}</b> · ${esc(tn('n_visits', n))}${approx(total) ? `<span class="usd"> · ${esc(approx(total))}</span>` : ''}</p>`;
  }
  function renderCards() {
    $('#packPrice').innerHTML = priceHtml(choice());
    for (const m of ['private', 'group']) {
      $('#who-' + m).innerHTML = optPrice(m);
      for (const h of ['daily', 'month', 'custom']) $(`#how-${h} [data-mode=${m}]`).innerHTML = optPrice(m, h);
    }
    const note = $('#fxNote');
    note.hidden = shown === 'USD' || !rates;
    note.innerHTML = th('fx_note', { shown: esc(window.AZCurrency.name(shown)), charged: esc(window.AZCurrency.name(cat.chargeCurrency)) }, 'https://www.exchangerate-api.com');
    // Phones: a bar at the bottom with the lowest price and "Book now", hidden while the booking form is on screen.
    const from = unitCents('group'), single = unitCents('private');
    const ltr = (cents) => ({ price: `<bdi dir="ltr">${esc(local(cents))}</bdi>` });
    $('#fromPrice').innerHTML = `${th('from_visit', ltr(from))}<small>${th('from_single', ltr(single))}</small>`;
    if ($('#heroFrom')) $('#heroFrom').textContent = local(from);
    if ($('#heroSingle')) $('#heroSingle').textContent = local(single);
  }
  const bar = $('#bookBar');
  bar.hidden = false;
  // Hidden while the top of the page (its buttons and the numbers) or the booking form is on screen, so there is one
  // "book" button at a time and the bar never covers the numbers.
  if ('IntersectionObserver' in window) {
    const seen = new Set();
    bar.classList.add('away');
    const watch = new IntersectionObserver((entries) => {
      for (const e of entries) (e.isIntersecting ? seen.add(e.target) : seen.delete(e.target));
      bar.classList.toggle('away', seen.size > 0);
    }, { rootMargin: '-80px 0px 0px 0px' }); // the part under the sticky header does not count
    watch.observe($('#top'));
    watch.observe($('#plans')); // the package has its own button
    watch.observe($('#book'));
  }
  // Currency menu
  const pick = $('#curPick');
  pick.innerHTML = window.AZCurrency.options(rates).map((c) => `<option value="${esc(c)}" ${c === shown ? 'selected' : ''}>${esc(c)}</option>`).join('');
  $('#curBox').hidden = !rates;
  pick.addEventListener('change', () => {
    shown = pick.value;
    window.AZCurrency.set(shown);
    renderCards();
    updateSummary();
  });

  // Form
  $('#language').innerHTML = cat.languages.map((l) => `<option value="${esc(l.code)}" ${l.code === I.lang ? 'selected' : ''}>${esc(l.label)}</option>`).join('');

  // ---------- The package: three short steps ----------
  const side = $('#pkSide'), stepEls = [...side.querySelectorAll('.pkstep')], plansEl = $('#plans');
  const calmNow = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cdate = (iso, o) => new Date(iso + 'T00:00:00Z').toLocaleDateString(`${I.locale}-u-nu-latn-ca-gregory`, { timeZone: 'UTC', ...o });
  // The calendar shows four weeks at a time, from this week to a year ahead. In "Days I pick" each tap adds or removes a
  // day; otherwise a tap sets the first day. The week begins on Sunday in Arabic, else on Monday.
  const weekStart = { ar: 0, fa: 6 }[I.lang] ?? 1, WEEKS = 28; // Sunday for Arabic, Saturday for Persian, else Monday
  const calFrom = day(pk.start, -((new Date(pk.start + 'T00:00:00Z').getUTCDay() - weekStart + 7) % 7));
  const isFull = (iso) => pk.mode === 'private' && (cat.individualFull.closed || fullDays.has(iso));
  function renderCal() {
    const c = choice(), on = new Set(c.visits ? daysOf(c) : []), first = day(calFrom, pk.weeks * WEEKS);
    // 2023-01-01 was a Sunday.
    $('#cal').innerHTML = Array.from({ length: 7 }, (_, i) => `<i aria-hidden="true">${esc(cdate(day('2023-01-01', weekStart + i), { weekday: 'short' }))}</i>`).join('')
      + Array.from({ length: WEEKS }, (_, i) => {
        const iso = day(first, i), full = isFull(iso), off = iso < cat.today || iso > lastDay || (full && !on.has(iso));
        return `<button type="button" data-day="${iso}" aria-pressed="${on.has(iso)}" aria-label="${esc(fmtDate(iso))}"${off ? ' disabled' : ''}${full ? ' class="full"' : ''}>${!i || iso.endsWith('-01') ? `<small>${esc(cdate(iso, { month: 'short' }))}</small>` : ''}${Number(iso.slice(8))}</button>`;
      }).join('');
    $('#calPrev').disabled = pk.weeks === 0;
    $('#calNext').disabled = day(first, WEEKS) > lastDay;
  }
  $('#cal').addEventListener('click', (e) => {
    const b = e.target.closest('[data-day]');
    if (!b) return;
    const iso = b.dataset.day;
    if (choice().scheduleId !== 'days') pk.start = iso;
    else if (!picked.delete(iso)) picked.add(iso);
    changed();
    $('#cal').querySelector(`[data-day="${iso}"]`).focus({ preventScroll: true });
  });
  for (const [id, n] of [['#calPrev', -1], ['#calNext', 1]]) $(id).addEventListener('click', () => { pk.weeks += n; renderCal(); });

  // The step that is open, the answers given (each a button that opens its step again) and what the choice asks for.
  function showChoice() {
    const c = choice(), s = sched(c.scheduleId), days = c.scheduleId === 'days', input = $('#visitCount');
    const answers = [pk.mode && t(pk.mode === 'private' ? 'mode_private' : 'mode_group'), pk.how && $(`[data-how="${pk.how}"] b`).firstChild.textContent.trim()];
    stepEls.forEach((el, i) => {
      el.classList.toggle('now', i === pk.step);
      el.classList.toggle('done', i !== pk.step && !!answers[i]);
      if (answers[i]) el.querySelector('.pkdone b').textContent = answers[i];
    });
    side.dataset.step = pk.step;
    side.dataset.mode = c.mode;
    plansEl.classList.toggle('on', !!pk.mode);
    for (const b of side.querySelectorAll('[data-who]')) b.setAttribute('aria-pressed', b.dataset.who === pk.mode);
    for (const b of side.querySelectorAll('[data-how]')) b.setAttribute('aria-pressed', b.dataset.how === pk.how);
    $('#customKind').hidden = pk.how !== 'custom';
    $('#countBox').hidden = !['daily', 'fri'].includes(c.how);
    for (const el of $('#countBox').querySelectorAll('[data-for]')) el.hidden = el.dataset.for !== c.how;
    $('#tapHint').hidden = !$('#countBox').hidden;
    $('#tapHint').textContent = t(days ? 'pk_days' : 'pk_first');
    $('#renewBox').hidden = c.how !== 'month';
    if (s.max && !days) {
      const min = c.mode === 'group' ? cat.groupMin : 1;
      Object.assign(input, { min, max: s.max });
      if (document.activeElement !== input) input.value = c.count;
      $('#countLess').disabled = c.count <= min;
      $('#countMore').disabled = c.count >= s.max;
    }
    // A group with too few days picked, and enough days to make a month the better price.
    $('#minHint').hidden = !(days && c.mode === 'group' && c.visits < cat.groupMin);
    const m30 = sched('daily-30'), full = totalCents(unitCents(c.mode), m30.count, m30);
    $('#goPrivate').hidden = cat.individualFull.closed;
    $('#longHint').hidden = !(c.how === 'daily' && c.visits * unitCents(c.mode) >= full);
    $('#longHint span').textContent = t('pk_month', { price: local(full) });
    lights(pk.how ? c.visits : pk.mode === 'group' ? cat.groupMin : pk.mode ? 1 : 0);
  }
  $('#goPrivate').textContent = t('pk_ind');
  $('#goMonth').textContent = t('pk_month_go');
  // One light in the sky of the drawing for each visit (src/art.js packScene): decoration that counts, nothing more.
  const sky = [...plansEl.querySelectorAll('.pksky > g')];
  function lights(n) {
    let fresh = 0;
    sky.forEach((g, i) => {
      if (i < n && !g.classList.contains('x')) g.style.transitionDelay = `${fresh++ * 35}ms`;
      else if (i >= n) g.style.transitionDelay = '0ms';
      g.classList.toggle('x', i < n);
    });
    const text = n ? t('pk_lights', { visits: tn('n_visits', n) }) : '';
    if ($('#pkLights').textContent !== text) $('#pkLights').textContent = text;
  }
  // Keeps the number of visits within what is possible for the choice.
  function within() {
    const min = pk.mode === 'private' ? 1 : cat.groupMin;
    for (const [k, id] of [['daily', 'daily-n'], ['fri', 'fri-n']]) pk[k] = Math.max(min, Math.min(sched(id).max, Math.round(pk[k]) || min));
  }
  // Opens a step, moves the focus to its question and, when it is not all on screen, the page to the package.
  function openStep(n) {
    pk.step = n;
    pk.weeks = 0;
    changed(true);
    const el = stepEls[n];
    el.querySelector('h3').focus({ preventScroll: true });
    inView();
  }
  // Moves the page only as far as needed: the top of the package under the header, or further when the open step ends below the screen.
  function inView() {
    const box = stepEls[pk.step].getBoundingClientRect(), head = 64, phone = matchMedia('(max-width: 860px)').matches;
    if (box.bottom <= innerHeight && box.top >= head) return;
    const top = (phone ? plansEl : side).getBoundingClientRect().top - head, below = Math.min(box.bottom + 8 - innerHeight, box.top - head - 8);
    scrollBy({ top: Math.max(top, below), behavior: calmNow() ? 'auto' : 'smooth' });
  }
  const nextStep = () => (!pk.mode ? 0 : !pk.how ? 1 : 2);
  side.addEventListener('click', (e) => {
    const b = e.target.closest('[data-who],[data-how],.pkdone');
    if (!b) return;
    if (b.dataset.who) pk.mode = b.dataset.who;
    if (b.dataset.how) pk.how = b.dataset.how;
    openStep(b.matches('.pkdone') ? Number(b.closest('.pkstep').dataset.step) : nextStep());
  });
  $('#goPrivate').addEventListener('click', () => { pk.mode = 'private'; changed(true); $('#packGo').focus({ preventScroll: true }); });
  $('#goMonth').addEventListener('click', () => { pk.how = 'month'; changed(true); $('#cal [aria-pressed=true]')?.focus({ preventScroll: true }); inView(); });
  if (cat.individualFull.closed) {
    const b = $('[data-who=private]');
    b.disabled = true;
    b.querySelector('small').textContent = t('ind_closed');
  }
  // The name written in the headline: the choices speak of that person, and the booking form has it already.
  const pkName = $('#pkName'), plain = Object.fromEntries([...side.querySelectorAll('[data-named]')].map((el) => [el.dataset.named, el.textContent]));
  function named(fromForm) {
    const name = pkName.value.trim();
    if (!fromForm) { $('#forName').value = name; if (name) fieldMsg($('#forName'), ''); }
    for (const el of side.querySelectorAll('[data-named]')) el.textContent = name ? t(el.dataset.named === 'private' ? 'pk_only' : 'pk_named', { name }) : plain[el.dataset.named];
  }
  pkName.addEventListener('input', () => named());
  pkName.addEventListener('change', () => updateSummary());
  pkName.addEventListener('keydown', (e) => { if (e.key === 'Enter') pkName.blur(); });
  const say = (el, text) => { el.textContent = text; el.hidden = !text; };
  function changed(fix = false) {
    if (fix) within();
    showChoice();
    renderCal();
    // Full days are said at once; other gaps only on "Continue".
    say($('#packMsg'), noPlace(choice()));
    renderCards();
    updateSummary();
  }
  const count = $('#visitCount'), counted = () => (choice().how === 'fri' ? 'fri' : 'daily');
  for (const [id, n] of [['#countLess', -1], ['#countMore', 1]]) $(id).addEventListener('click', () => { pk[counted()] += n; changed(true); });
  // While a number is typed it may be too small; it is put right when the client leaves the field.
  count.addEventListener('input', () => { pk[counted()] = Number(count.value); changed(); });
  count.addEventListener('change', () => { within(); count.value = pk[counted()]; changed(true); });
  for (const el of [$('#customKind'), $('#renewPick')]) el.addEventListener('change', () => { if (el.id === 'customKind') pk.weeks = 0; changed(true); });

  const values = () => {
    const f = new FormData(form), c = choice();
    return {
      planId: c.planId, scheduleId: c.scheduleId, startDate: c.startDate, count: c.count, dates: c.dates, mode: c.mode,
      forName: f.get('forName'), relationship: f.get('relationship'), personStatus: f.get('personStatus'), duas: f.get('duas'),
      giftEmail: $('#gift').checked ? f.get('giftEmail') : '', clientName: f.get('clientName'), clientEmail: f.get('clientEmail'),
      country: f.get('country'), language: f.get('language'), updateChannel: f.get('updateChannel'), phone: f.get('phone'),
      newsOptIn: $('#news').checked, discountCode: (f.get('discountCode') || '').trim(), ...window.AZ.visitSource(),
    };
  };

  // The first and last visit in one line, in the way of the page's language: "28 December 2026 – 3 January 2027".
  function span(a, b) {
    if (a === b) return cdate(a, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const f = new Intl.DateTimeFormat(`${I.locale}-u-nu-latn-ca-gregory`, { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
    return f.formatRange(new Date(a + 'T00:00:00Z'), new Date(b + 'T00:00:00Z'));
  }

  let seq = 0;
  async function updateSummary() {
    const v = values(), p = pack, s = sched(v.scheduleId), bad = problem(choice());
    $('#giftBox').hidden = !$('#gift').checked;
    $('#phoneBox').hidden = (form.querySelector('input[name=updateChannel]:checked')?.value || 'Email') === 'Email';
    $('#phone').required = !$('#phoneBox').hidden;
    $('#giftEmail').required = $('#gift').checked;
    const rows = [[t('sum_for'), v.forName?.trim() || t('not_entered')], [t('sum_mode'), t(v.mode === 'private' ? 'mode_private' : 'mode_group')]];
    rows.push([t('sum_schedule'), schedName(s)]);
    const mine = ++seq;
    let q = null;
    // A discount code that does not apply is explained under its box, and the price is shown without it.
    let codeErr = '';
    if (!bad) try { q = await api('POST', '/api/quote', v); } catch (err) {
      if (v.discountCode) { codeErr = err.message; try { q = await api('POST', '/api/quote', { ...v, discountCode: '' }); } catch { /* shown below */ } }
    }
    if (mine !== seq) return;
    $('#codeMsg').textContent = codeErr;
    $('#codeMsg').hidden = !codeErr;
    if (q) {
      rows.push([t('sum_visits'), s && s.renews ? t('visits_renews', { n: q.visits }) : q.visits], [t('sum_first'), fmtDate(q.firstDate)]);
      if (q.visits > 1) rows.push([t('sum_last'), fmtDate(q.lastDate)]);
      if (s && s.discountPct) rows.push([t('sum_discount'), s.discountPct + '%']);
      if (q.discount) rows.push([t('sum_code'), `${q.discount.code} · ${t('pct_off', { n: q.discount.percent })}`]);
    }
    // The first and last visit under the choices, and the choice as one line at the top of the form ("Change" goes back up).
    const extra = s.pattern === 'thursday' ? t('grp_thursday') : '';
    $('#whenLine').textContent = q ? [extra, span(q.firstDate, q.lastDate)].filter(Boolean).join(' · ') : '';
    $('#chosenText').textContent = [t(v.mode === 'private' ? 'mode_private' : 'mode_group'), schedName(s), q ? tn('n_visits', q.visits) : ''].filter(Boolean).join(' · ');
    $('#sumRows').innerHTML = rows.map(([k, val]) => `<div class="row"><span>${esc(k)}</span><b>${esc(val)}</b></div>`).join('');
    const monthly = s && s.renews;
    const per = (price) => (monthly ? t('price_a_month', { price }) : price);
    if (!q) $('#sumTotal').textContent = t('choose_valid_date');
    else if (shown === q.currency || (!rates && q.currency === 'USD')) {
      $('#sumTotal').textContent = per(charged(q));
    } else {
      // Dollar prices are exact (they are the base); other currencies are approximate.
      const main = shown === 'USD' || !rates ? esc(per(usd(q.basePriceCents))) : `<span class="small">${th('about')}</span> ${esc(per(local(q.basePriceCents)))}`;
      const dollars = shown !== 'USD' && rates && q.currency !== 'USD' ? ` (US${usd(q.basePriceCents)})` : '';
      $('#sumTotal').innerHTML = `${main}<span class="charged">${th('you_pay', { price: esc(per(charged(q) + dollars)) })}</span>`;
    }
    // The price of one visit under the total, so a larger number is understood.
    const one = q && q.visits > 1 ? `${local(Math.round(q.basePriceCents / q.visits))} ${t('per_visit')}` : '';
    if (one) $('#sumTotal').insertAdjacentHTML('beforeend', `<span class="each">${esc(one)}</span>`);
    // What the discounts save, against the same visits at the full price of one visit.
    if (q) {
      const saved = unitCents(v.mode) * q.visits - q.basePriceCents;
      if (saved > 0) $('#sumTotal').insertAdjacentHTML('beforeend', `<span class="save">${th('you_save', { price: `<bdi>${esc(per(local(saved)))}</bdi>` })}</span>`);
    }
    // On phones, where the summary is not beside the form, a slim bar keeps the total in view (steps 1 to 3).
    $('#pbTotal').textContent = q ? per(shown === q.currency || (!rates && q.currency === 'USD') ? charged(q) : local(q.basePriceCents)) : '';
    $('#pbVisits').textContent = q ? (s && s.renews ? t('visits_renews', { n: q.visits }) : [tn('n_visits', q.visits), one].filter(Boolean).join(' · ')) : '';
    // "Your plan includes:" and the plan's full contents as a list ("Everything in ..." written out).
    const items = I.contents?.[p.id] || p.items;
    $('#sumIncl').innerHTML = `<p>${esc(t('plan_includes'))}</p><ul>${items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
    if (!$('#review').hidden) renderReview();
  }
  // The last step: what the client typed, in two groups with "Edit" (a mistyped email means no updates), and, on
  // phones only, the plan and price (on a computer the summary stays beside the form).
  function renderReview() {
    const v = values();
    const lab = (sel) => (document.querySelector(sel)?.textContent || '').replace(/\s*\(.*\)\s*$/, '').trim();
    const picked = (name) => form.querySelector(`input[name=${name}]:checked`)?.closest('label')?.textContent.trim() || '';
    const opt = (id) => $(id).selectedOptions[0]?.textContent || '';
    const row = ([k, val]) => `<div class="row"><span>${esc(k)}</span><b><bdi>${esc(val)}</bdi></b></div>`;
    const mine = v.relationship === 'Myself';
    const group = (n, rows) => `<div class="chk"><div class="chkhead"><b>${esc(marks[n]?.textContent || '')}</b><button type="button" class="linkbtn" data-go="${n}">${th('chk_edit')}</button></div>${rows.filter(([, x]) => x).map(row).join('')}</div>`;
    const who = [[t('sum_for'), v.forName?.trim()], [lab('label[for=relationship]'), opt('#relationship')], [lab('#personLbl'), mine ? '' : picked('personStatus')],
      [t('chk_duas'), v.duas?.trim() || t('chk_none')], [lab('label[for=giftEmail]'), v.giftEmail]];
    const you = [[lab('label[for=clientName]'), v.clientName], [lab('label[for=clientEmail]'), v.clientEmail], [lab('label[for=country]'), v.country],
      [lab('label[for=language]'), opt('#language')], [lab('#updLbl'), picked('updateChannel')], [lab('label[for=phone]'), $('#phoneBox').hidden ? '' : v.phone]];
    const review = $('#review');
    const inclOpen = !!review.querySelector('details[open]');
    review.hidden = false;
    review.innerHTML = group(0, who) + group(1, you)
      + `<div class="ponly">${[...$('#sumRows').children].slice(1).map((x) => x.outerHTML).join('')}<div class="total">${$('#sumTotal').innerHTML}</div><details class="incl"${inclOpen ? ' open' : ''}><summary>${esc($('#sumIncl p').textContent)}</summary>${$('#sumIncl ul').outerHTML}</details></div>`;
  }

  // The form in three short steps: who it is for, your details, check and pay.
  // Without scripts all steps show at once and the form still works.
  const steps = [...form.querySelectorAll('.step')];
  const marks = [...document.querySelectorAll('#steps li')];
  let step = 0;
  function go(n, scroll = true) {
    step = Math.max(0, Math.min(steps.length - 1, n));
    steps.forEach((el, i) => { el.hidden = i !== step; });
    marks.forEach((li, i) => {
      li.classList.toggle('done', i < step);
      if (i === step) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
    });
    const last = step === steps.length - 1;
    if (last) renderReview();
    $('#priceBar').hidden = false;
    $('#formBar').classList.toggle('last', last);
    $('#stepNav').classList.toggle('last', last);
    $('#stepBack').hidden = step === 0;
    $('#stepNext').hidden = step === steps.length - 1;
    if (scroll) form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (step > 0) { window.AZ.track('form'); window.AZ.track('step' + (step + 2)); } // step2 = the form opened
  }
  // Moves on only when the visible fields of this step are filled in correctly; what is missing is said under each field,
  // in the language of the page (the browser's own bubbles use the browser's language).
  function stepOk() {
    let first = null;
    const seen = new Set();
    for (const el of steps[step].querySelectorAll('input[name], select[name], textarea[name]')) {
      if (el.closest('[hidden]') || seen.has(el.name)) continue;
      seen.add(el.name);
      const ok = fieldOk(el);
      fieldMsg(el, ok ? '' : I.fieldErrors[el.name] || el.validationMessage);
      if (!ok) first ||= el;
    }
    if (first) {
      first.focus({ preventScroll: true });
      (first.closest('.radio') || first).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' });
    }
    return !first;
  }
  for (const ev of ['input', 'change']) form.addEventListener(ev, (e) => { if (e.target.getAttribute('aria-invalid') && fieldOk(e.target)) fieldMsg(e.target, ''); });
  // Booking for oneself: one name serves for both, and there is no need to ask whether the person is living.
  const forLabel = $('#forNameLbl').textContent, forHint = $('#forName').placeholder;
  let gave = '', got = ''; // names filled in here (name of the person, client's name): only these are ever taken out again
  function selfOnly() {
    const mine = $('#relationship').value === 'Myself', box = $('#personBox'), name = $('#forName');
    if (mine) form.querySelector('input[name=personStatus][value=living]').checked = true;
    else if (box.hidden) form.querySelectorAll('input[name=personStatus]').forEach((r) => { r.checked = false; });
    box.hidden = mine;
    $('#forNameLbl').textContent = mine ? document.querySelector('label[for=clientName]').textContent : forLabel;
    name.placeholder = mine ? '' : forHint;
    if (mine && !name.value.trim() && $('#clientName').value) { name.value = gave = $('#clientName').value; fieldMsg(name, ''); }
    else if (!mine && gave && name.value === gave) name.value = gave = '';
  }
  function shareName() {
    const mine = $('#relationship').value === 'Myself', you = $('#clientName');
    if (mine && (!you.value.trim() || you.value === got)) you.value = got = $('#forName').value;
    else if (!mine && got && you.value === got) you.value = got = '';
  }
  form.classList.add('stepped');
  $('#steps').hidden = false;
  $('#stepNav').hidden = false;
  const onward = () => { if (!stepOk()) return; if (step === 0) shareName(); go(step + 1); };
  $('#stepNext').addEventListener('click', onward);
  $('#stepBack').addEventListener('click', () => go(step - 1));
  $('#review').addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) go(Number(b.dataset.go)); });
  // The discount code sits under the price: in the summary on a computer, in the last step on a phone.
  const wide = matchMedia('(min-width: 861px)');
  // The button to book sits at the end of the last step on a computer; on a phone, in the bar that stays in view.
  const placeCode = () => {
    if (wide.matches) { $('#sumTotal').after($('#codeBox')); steps[steps.length - 1].insertBefore($('#bookEnd'), $('#bookMsg')); }
    else { $('#review').after($('#codeBox')); $('#formBar').append($('#bookEnd')); }
  };
  // The box for a code opens on request: an empty one sends people away to look for a code.
  const openCode = (focus) => { $('#codeField').hidden = false; $('#codeOpen').hidden = true; if (focus) $('#discountCode').focus(); };
  $('#codeField').hidden = true;
  $('#codeOpen').hidden = false;
  $('#codeOpen').addEventListener('click', () => openCode(true));
  // On a computer the box stands beside the form, not in it (form="bookForm" on the field keeps it part of the form), so the
  // form does not hear its changes. Enter checks the code; it never sends the form.
  $('#discountCode').addEventListener('change', () => { if (!form.contains($('#codeBox'))) updateSummary(); });
  $('#discountCode').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); updateSummary(); } });
  wide.addEventListener('change', placeCode);
  placeCode();
  go(0, false);

  form.addEventListener('change', (e) => {
    if (e.target.id === 'relationship') { selfOnly(); pkName.value = $('#forName').value; named(true); }
    updateSummary();
  });
  form.addEventListener('input', (e) => { if (e.target.id === 'forName') { pkName.value = e.target.value; named(true); updateSummary(); } });
  // Started filling in the form (for the Analysis section's funnel).
  for (const ev of ['input', 'change']) form.addEventListener(ev, () => window.AZ.track('form'), { once: true });
  $('#packGo').addEventListener('click', (e) => {
    e.preventDefault();
    const bad = problem(choice());
    say($('#packMsg'), bad);
    if (bad) return;
    go(0, false);
    openBooking();
  });
  // The booking form shows only once the visits are chosen (Dec 2026, owner). It opens with a short animation (CSS .anim,
  // replayed when another plan is chosen), then the page glides down to it.
  const book = $('#book');
  function openBooking() {
    const first = !book.classList.contains('open');
    book.classList.add('open');
    window.AZ.track('step2');
    book.classList.remove('anim');
    void book.offsetWidth; // restart the animation
    book.classList.add('anim');
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Phones: the form fills the section, which (unlike the form) is not moving while it opens, so the glide ends exactly.
    const to = matchMedia('(max-width: 600px)').matches ? book : form;
    setTimeout(() => to.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' }), first ? 60 : 0);
  }
  // Arriving with #book in the address (an old link): open it with the month in a group that is chosen at first.
  if (location.hash === '#book') { pk.mode = 'group'; pk.how = 'month'; pk.step = 2; openBooking(); }
  // The visits are chosen in one place only, beside the package (Dec 2026, owner: the form repeated them); the form shows
  // the choice in one line, and "Change" goes back up to it.
  $('#chosenBox').hidden = false;
  $('#chosenChange').addEventListener('click', () => {
    plansEl.scrollIntoView({ behavior: calmNow() ? 'auto' : 'smooth' });
    $('#pkTitle').focus({ preventScroll: true });
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (step < steps.length - 1) { onward(); return; } // Enter in a field moves to the next step
    const btn = $('#bookBtn'), msg = $('#bookMsg');
    btn.disabled = true;
    showMsg(msg, '');
    try {
      const r = await api('POST', '/api/bookings', values());
      if (r.payChoice) {
        showMsg(msg, t('saved_choose', { ref: r.ref }), 'ok');
        location.assign(here(r.link) + '#pay');
        return;
      }
      if (r.checkoutUrl) {
        showMsg(msg, t('saved_pay', { ref: r.ref }), 'ok');
        location.assign(r.checkoutUrl);
        return;
      }
      showMsg(msg, [tn('received', r.totalVisits, { ref: r.ref, price: money(r.priceCents, r.currency) }),
        r.checkoutError ? r.checkoutError : t('link_soon'), t('confirmation_coming')].join(' '), 'ok');
      const a = document.createElement('a');
      a.href = here(r.link); a.className = 'btn teal sm mt'; a.textContent = t('open_booking');
      const acc = document.createElement('a');
      acc.href = here('/account'); acc.className = 'btn ghost sm mt'; acc.textContent = t('all_bookings');
      msg.append(document.createElement('br'), a, ' ', acc);
      // Booked: the button goes away, so the same booking cannot be sent twice.
      $('#formBar').hidden = true;
      $('#bookEnd').hidden = true;
      msg.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (err) {
      showMsg(msg, err.message, 'err');
    } finally { btn.disabled = false; }
  });


  // A signed-in client books with their account: their details are filled in and the email is fixed.
  try {
    const { client: c } = await api('GET', '/api/account/me');
    if (c) {
      if (c.name) $('#accountLink').textContent = t('account_named', { name: c.name.split(' ')[0] });
      const set = (id, v) => { if (v && !$(id).value) $(id).value = v; };
      set('#clientName', c.name); set('#clientEmail', c.email); set('#country', c.country); set('#phone', c.phone);
      $('#clientEmail').value = c.email;
      $('#clientEmail').readOnly = true;
      if (c.language && I.lang === 'en') $('#language').value = c.language; // a language section keeps its own language
      const ch = c.updateChannel && form.querySelector(`input[name=updateChannel][value="${c.updateChannel}"]`);
      if (ch) ch.checked = true;
      $('#news').checked = c.newsOptIn;
      $('#news').closest('.opts').hidden = true; // changed in My account
      const note = $('#signedInNote');
      note.hidden = false;
      note.textContent = t('signed_in_note', { email: c.email });
    }
  } catch { /* booking works without an account too */ }

  // A discount code in a campaign link (?code=RAMADAN15) fills the box, and is remembered while the tab is open.
  try {
    const fromLink = new URLSearchParams(location.search).get('code');
    if (fromLink) sessionStorage.setItem('az_code', fromLink.slice(0, 24));
    const saved = sessionStorage.getItem('az_code');
    if (saved) { $('#discountCode').value = saved; openCode(); }
  } catch { /* private browsing: the client can type it */ }

  $('#howBox').hidden = false;
  if (!pkName.value) pkName.value = $('#forName').value; else named(); // typed while the page was loading, or kept by the browser
  if (pkName.value) named(true);
  changed(true);
})();
