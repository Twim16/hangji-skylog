/* Preview helper: seed a multi-day fixture, centre the month card and let the
 * capture tool hover it to open the month-grid detail. */
(async () => {
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const fixture = await import('./scripts/previews/fixture.js');
  fixture.seedPreviewData();
  await sleep(280);
  const card = document.getElementById('monthCard');
  if (card) {
    const top = card.getBoundingClientRect().top + window.scrollY;
    window.scrollTo(0, Math.max(0, top - 80));
  }
  await sleep(360);
  return JSON.stringify({
    days: document.querySelectorAll('#monthDetailGrid .month-cal-cell:not(.is-out)').length,
    today: document.querySelector('#monthDetailGrid .month-cal-cell.is-today').textContent.trim(),
    top: card ? Math.round(card.getBoundingClientRect().top) : null
  });
})()
