// Print button on printable pages (invoices, letters, stationery).
document.getElementById('print')?.addEventListener('click', () => window.print());
// Shown as a small picture in a list of items (an address ending in #thumb): the sheet alone.
if (location.hash === '#thumb') document.body.classList.add('thumb');
