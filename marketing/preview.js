// The preview on GitHub Pages: answers the screens' questions from the answers recorded by scripts/build-preview.js,
// and refuses every change. Nothing here is real and nothing is saved.
'use strict';
(function () {
  const answers = window.PREVIEW_ANSWERS || {};
  const NO = 'This is a preview with sample details. Nothing is saved here; the real Marketing System runs on your server.';
  const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const realFetch = window.fetch.bind(window);
  window.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url, location.href);
    const at = url.pathname.indexOf('/api/');
    if (at < 0) return realFetch(input, init);
    const key = url.pathname.slice(at + 4) + url.search;
    if ((init.method || 'GET').toUpperCase() !== 'GET') return reply(400, { error: NO });
    if (key in answers) return reply(200, answers[key]);
    const path = key.split('?')[0];
    const near = Object.keys(answers).find((k) => k.split('?')[0] === path);
    return near ? reply(200, answers[near]) : reply(404, { error: 'This page is not in the preview.' });
  };
  const note = document.createElement('div');
  note.className = 'preview-note';
  note.textContent = 'Preview with sample details: nothing here is real, and nothing you change is saved.';
  document.body.prepend(note);
})();
