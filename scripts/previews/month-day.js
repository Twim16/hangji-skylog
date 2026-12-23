/* Preview helper: seed the multi-day fixture, open the month detail and click a
 * flight day to show the per-flight day detail view. */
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
  await sleep(320);
  document.getElementById('monthToggle').click();
  await sleep(460);
  const cells = Array.from(document.querySelectorAll('#monthDetailGrid .month-cal-cell[data-date]'));
  const cell =
    cells.find((c) => c.classList.contains('is-mixed')) ||
    cells.find((c) => c.classList.contains('is-real')) ||
    cells.find((c) => c.classList.contains('is-sim'));
  if (cell) cell.click();
  await sleep(480);
  if (card) card.scrollIntoView({ block: 'start' });
  await sleep(260);
  return JSON.stringify({
    date: cell && cell.getAttribute('data-date'),
    title: (document.getElementById('monthDayTitle') || {}).textContent,
    cards: document.querySelectorAll('.day-flight-card').length,
    dayOpen: !document.getElementById('monthDayView').hidden
  });
})()
