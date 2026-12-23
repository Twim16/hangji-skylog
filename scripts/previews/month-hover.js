/* Preview helper: seed the multi-day fixture, open the month detail and hover a
 * flight day so the day-total tooltip is captured. */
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
    cells.find((c) => c.classList.contains('is-mixed') && !c.classList.contains('is-today')) ||
    cells.find((c) => c.classList.contains('is-mixed')) ||
    cells.find((c) => c.classList.contains('is-real')) ||
    cells.find((c) => c.classList.contains('is-sim'));
  if (cell) cell.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
  await sleep(280);
  const tip = document.getElementById('monthDayTip');
  return JSON.stringify({
    date: cell && cell.getAttribute('data-date'),
    tooltip: Boolean(tip && tip.classList.contains('is-visible')),
    tipText: tip ? tip.textContent.replace(/\s+/g, ' ').trim().slice(0, 120) : '',
    open: document.getElementById('monthCard').classList.contains('is-open')
  });
})()
