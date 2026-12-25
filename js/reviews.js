// Reviews (src/reviews.js homeSection): the row scrolls sideways; this file adds the arrows and the dots (one per
// review; the current one is the first fully in view). On its own, so the preview keeps it (scripts/build-preview.js,
// data-keep) and the arrows work there too. Safe to run twice: the dots are drawn afresh.
(() => {
  const $ = (s) => document.querySelector(s);
  const track = $('#revTrack'), nav = $('#revNav');
  if (!track || !nav) return;
  const slides = [...track.children];
  const dots = $('#revDots');
  dots.innerHTML = slides.map((x, i) => `<button type="button" aria-label="${i + 1} / ${slides.length}"></button>`).join('');
  const dotList = [...dots.children];
  let at = 0;
  const show = (i) => {
    i = Math.max(0, Math.min(slides.length - 1, i));
    // Scrolls the row to that review (left or right, whichever the page's direction); 'nearest' keeps the page still.
    slides[i].scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest', inline: 'start' });
  };
  const mark = () => {
    const box = track.getBoundingClientRect(), rtl = getComputedStyle(track).direction === 'rtl';
    at = slides.findIndex((s) => { const r = s.getBoundingClientRect(); return rtl ? r.right <= box.right + 2 && r.right >= box.left : r.left >= box.left - 2; });
    if (at < 0) at = 0;
    dotList.forEach((d, i) => d.setAttribute('aria-current', String(i === at)));
    const end = Math.abs(track.scrollLeft) >= track.scrollWidth - track.clientWidth - 4;
    $('#revPrev').disabled = Math.abs(track.scrollLeft) < 4;
    $('#revNext').disabled = end;
  };
  $('#revPrev').addEventListener('click', () => show(at - 1));
  $('#revNext').addEventListener('click', () => show(at + 1));
  dotList.forEach((d, i) => d.addEventListener('click', () => show(i)));
  track.addEventListener('scroll', () => requestAnimationFrame(mark), { passive: true });
  window.addEventListener('resize', mark);
  nav.hidden = track.scrollWidth <= track.clientWidth + 2;
  mark();
})();
