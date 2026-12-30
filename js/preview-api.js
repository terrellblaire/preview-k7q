// Only for the design preview on GitHub Pages (scripts/build-preview.js), which has no server: answers the home page's
// scripts, so the choices, calendar and prices of the package work there. Nothing is sent, saved or booked.
// `window.AZPREVIEW.catalog` (js/preview-data.js) is what /api/catalog said when the preview was built.
(() => {
  const cat = window.AZPREVIEW.catalog;
  cat.today = new Date(Date.now() + 3 * 36e5).toISOString().slice(0, 10); // Madinah is UTC+3 all year
  const day = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  function quote(v) {
    const p = cat.plans.find((x) => x.id === v.planId), s = cat.schedules.find((x) => x.id === v.scheduleId);
    const weekly = v.scheduleId === 'fri-n', from = v.startDate || cat.today;
    const first = weekly ? day(from, (4 - new Date(from + 'T00:00:00Z').getUTCDay() + 7) % 7) : from;
    const dates = v.scheduleId === 'days' ? [...v.dates].sort() : Array.from({ length: Number(v.count) || s.count }, (_, i) => day(first, i * (weekly ? 7 : 1)));
    const cents = Math.round((v.mode === 'private' ? p.privateCents : p.priceCents) * dates.length * (100 - s.discountPct) / 100);
    return { mode: v.mode, visits: dates.length, firstDate: dates[0], lastDate: dates.at(-1), basePriceCents: cents, baseCurrency: 'USD', priceCents: Math.round(cents * cat.chargeRate), currency: cat.chargeCurrency };
  }
  const answer = (status, data) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
  window.fetch = async (url, opts = {}) => {
    if (url === '/api/catalog') return answer(200, cat);
    if (url === '/api/quote') return answer(200, quote(JSON.parse(opts.body)));
    if (url === '/api/t') return answer(200, {});
    return answer(404, { error: 'This is only the design preview: nothing is booked here.' });
  };
})();
