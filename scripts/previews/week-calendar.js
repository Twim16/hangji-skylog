/* Preview helper: seed a multi-day fixture, switch the 7-day card to the last
 * 7 calendar days and open its detail panel. */
(async () => {
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const fixture = await import('./scripts/previews/fixture.js');
  fixture.seedPreviewData();
  await sleep(240);
  document.querySelector('.week-mode-btn[data-week-mode="calendar"]').click();
  await sleep(300);
  document.getElementById('weekToggle').click();
  await sleep(420);
  return JSON.stringify({
    total: document.getElementById('stat168').textContent,
    rows: document.querySelectorAll('.week-row').length,
    open: document.getElementById('weekCard').classList.contains('is-open')
  });
})()
