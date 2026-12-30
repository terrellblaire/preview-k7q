// The language of the staff screens: English as written in the code, or Persian from a dictionary of the English texts
// (window.UI_FA: { English: Persian }, where {0}, {1}... stand for numbers, names and dates). Each person chooses with the
// button in the header; the choice stays in their browser. The same file serves the Staff App and the Marketing System:
// change both copies together. What clients and staff typed is never translated: mark such places translate="no".
(() => {
  const KEY = 'uiLang';
  const saved = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
  const root = document.documentElement;
  const fa = saved() === 'fa';
  const UILang = window.UILang = {
    lang: fa ? 'fa' : 'en',
    // Western digits and the Gregorian calendar, as everywhere else in the business.
    locale: fa ? 'fa-IR-u-nu-latn-ca-gregory' : null,
    text: (s) => s,
  };
  if (fa) {
    root.lang = 'fa'; root.dir = 'rtl';
    if (window.AZI18N) window.AZI18N.locale = 'fa-IR'; // dates in common.js
  }

  // ---------- the translator ----------
  const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const LATIN = /[A-Za-z]{2}/;
  // One dictionary: exact texts, and texts with values in them as patterns (the most specific first).
  const PLURAL = /^(?:e?s)?(?: (?:is|are|was|were|has|have))?$/;
  function translator(dict, base) {
    const exact = new Map(), patterns = [], cache = new Map();
    for (const [en, to] of Object.entries(dict)) {
      if (!/\{\d+\}/.test(en)) { exact.set(en, to); continue; }
      const parts = en.split(/\{(\d+)\}/);
      const letters = parts.filter((x, i) => i % 2 === 0).join('').replace(/[^A-Za-z]/g, '').length;
      if (letters < 2) continue;
      let re = '^'; const ids = [];
      parts.forEach((p, i) => {
        if (i % 2 === 0) { re += escRe(p); return; }
        ids.push(p);
        // "visit{1}" is a plural: only an s (or "s were"), or something that is not a letter, may follow the word.
        re += /[A-Za-z]$/.test(parts[i - 1]) ? '(e?s(?: (?:is|are|was|were|has|have))?(?![A-Za-z])|(?![A-Za-z])[^]*?)' : '([^]*?)';
      });
      patterns.push({ re: new RegExp(re + '$'), ids, to, letters, hint: parts.filter((x, i) => i % 2 === 0).sort((a, b) => b.length - a.length)[0] });
    }
    patterns.sort((a, b) => b.letters - a.letters);
    // "Behind" in a table is "behind" inside a sentence: the first letter may be of either size.
    const swap = (s) => (s[0] === s[0].toUpperCase() ? s[0].toLowerCase() : s[0].toUpperCase()) + s.slice(1);
    const same = (s) => exact.get(s) ?? exact.get(swap(s)) ?? (base ? base.same(s) : null);
    function find(s) {
      for (const p of patterns) {
        if (!s.includes(p.hint)) continue;
        const m = p.re.exec(s);
        if (!m) continue;
        const v = {};
        p.ids.forEach((id, i) => { v[id] = PLURAL.test(m[i + 1]) ? '' : tr(m[i + 1]); });
        // "{0} to {1}" fits half the language. Short patterns count only when nothing but names, numbers and dates is left inside.
        if (p.letters < 12 && Object.values(v).some((x) => /(^|\s)[a-z]{2,}(?=\s|$|[.,;:])/.test(x))) continue;
        return p.to.replace(/\{(\d+)\}/g, (x, id) => v[id] ?? '');
      }
      return base ? base.find(s) : null;
    }
    // The whole text, then without the separators around it, then piece by piece ("a · b", "a, b").
    function tr(s) {
      if (!s || !LATIN.test(s)) return s;
      if (cache.has(s)) return cache.get(s);
      let out = null;
      const [, pre, mid, post] = /^([\s·•—–:;,.()+↗←→✓!-]*)([^]*?)([\s·•—–:;,()↗←→✓…-]*)$/.exec(s);
      const flat = (x) => x.replace(/\s+/g, ' ');
      const cuts = [['', s.trim(), ''], [pre, mid, post], ['', (pre + mid).trim(), post], [pre, (mid + post).trim(), '']];
      // Exact texts first, whatever stands around them; only then the patterns.
      for (const [a, b, c, fn] of [...cuts.map((x) => [...x, same]), ...cuts.map((x) => [...x, find])]) {
        const hit = b && fn(flat(b));
        if (hit == null || hit === '') continue;
        const keep = (x) => x.replace(/,/g, '،').replace(/;/g, '؛');
        const lead = a ? keep(a) : /^\s*/.exec(s)[0];
        const tail = c ? keep(c) : /\s*$/.exec(s)[0];
        out = lead + hit + tail;
        break;
      }
      for (const [sep, join, all] of [[' · ', ' · ', false], ['. ', '. ', false], ['; ', '؛ ', false], [': ', ': ', false], [', ', '، ', true]]) {
        if (out !== null || !s.includes(sep)) continue;
        const bits = s.split(sep), done = bits.map(tr);
        const changed = done.map((x, i) => x !== bits[i] || !LATIN.test(bits[i]));
        if (all ? changed.every(Boolean) : done.some((x, i) => x !== bits[i])) out = done.join(join);
      }
      const bracket = out === null && /^([^]+) \(([^()]+)\)$/.exec(s); // "Visits done on their day (%)"
      if (bracket && tr(bracket[1]) !== bracket[1]) out = `${tr(bracket[1])} (${tr(bracket[2])})`;
      if (out === null) out = s;
      if (cache.size > 5000) cache.clear();
      cache.set(s, out);
      return out;
    }
    return { same, find, tr };
  }
  UILang.translator = translator; // for the tests
  // Country names in English, as chosen or typed in lists (a few that are also people's names are left out).
  function countries() {
    const out = {}, AZ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    try {
      const en = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' }), to = new Intl.DisplayNames(['fa'], { type: 'region', fallback: 'none' });
      for (const a of AZ) for (const b of AZ) { const n = en.of(a + b); if (n && to.of(a + b) && !/^(Jordan|Chad|Georgia)$/.test(n)) out[n] = to.of(a + b); }
      out.Turkey = to.of('TR');
    } catch { /* old browser: they stay in English */ }
    return out;
  }

  const ATTRS = ['placeholder', 'title', 'aria-label', 'alt', 'data-l', 'label'];
  const SKIP = 'script,style,textarea,[translate="no"]';
  const seen = new WeakMap(); // text node or element -> what we wrote, so our own changes are left alone
  let main, scopes;
  const pick = (el) => (scopes.find(([sel]) => el.closest(sel)) || [0, main])[1];
  function doText(n) {
    const el = n.parentElement, s = n.nodeValue;
    if (!el || !LATIN.test(s) || seen.get(n) === s || el.closest(SKIP)) return;
    const out = pick(el).tr(s);
    seen.set(n, out);
    // An option without a value sends its text to the server: keep sending the English.
    if (el.localName === 'option' && !el.hasAttribute('value')) el.setAttribute('value', s.trim());
    if (out !== s) n.nodeValue = out;
  }
  function doAttr(el, a) {
    const s = el.getAttribute(a);
    if (!s || !LATIN.test(s) || el.closest('[translate="no"]')) return;
    const mine = seen.get(el) || {};
    if (mine[a] === s) return;
    const out = pick(el).tr(s);
    seen.set(el, { ...mine, [a]: out });
    if (out !== s) el.setAttribute(a, out);
  }
  function walk(n) {
    if (n.nodeType === 3) return doText(n);
    if (n.nodeType !== 1 || n.matches('script,style')) return;
    for (const el of [n, ...n.querySelectorAll(ATTRS.map((a) => `[${a}]`).join(','))]) for (const a of ATTRS) if (el.hasAttribute(a)) doAttr(el, a);
    const it = document.createTreeWalker(n, NodeFilter.SHOW_TEXT), all = [];
    while (it.nextNode()) all.push(it.currentNode);
    all.forEach(doText);
  }
  if (fa && window.UI_FA) {
    main = translator({ ...countries(), ...window.UI_FA });
    scopes = Object.entries(window.UI_FA_SCOPES || {}).map(([sel, d]) => [sel, translator(d, main)]);
    UILang.text = main.tr;
    new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === 'childList') m.addedNodes.forEach(walk);
        else if (m.type === 'characterData') doText(m.target);
        else doAttr(m.target, m.attributeName);
      }
    }).observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    walk(root);
    for (const k of ['confirm', 'alert', 'prompt']) { const was = window[k].bind(window); window[k] = (s, ...rest) => was(main.tr(String(s ?? '')), ...rest); }
  }

  // ---------- the button ----------
  const other = fa ? 'en' : 'fa';
  document.addEventListener('DOMContentLoaded', () => {
    for (const b of document.querySelectorAll('[data-ui-lang]')) {
      b.textContent = fa ? 'English' : 'فارسی'; b.lang = other; b.dir = fa ? 'ltr' : 'rtl';
      b.setAttribute('aria-label', fa ? 'English' : 'فارسی');
      b.addEventListener('click', () => {
        // The page starts again in the other language, so anything typed and not saved would be lost: ask first.
        const typed = [...document.querySelectorAll('textarea,input[type=text]')].some((x) => x.offsetParent && x.value !== x.defaultValue && x.value.trim());
        if (typed && !confirm('Change the language now? What you typed and did not save will be lost.')) return;
        try { localStorage.setItem(KEY, other); } catch { /* private window: stays in English */ }
        location.reload();
      });
    }
  });
})();
