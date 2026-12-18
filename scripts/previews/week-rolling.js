/* Preview helper: seed a multi-day fixture and switch the 7-day card to the
 * continuous rolling 168H view. The capture tool then hovers the card to open
 * the detail panel (see package.json). */
(async () => {
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const fixture = await import('./scripts/previews/fixture.js');
  fixture.seedPreviewData();
  await sleep(240);
  document.querySelector('.week-mode-btn[data-week-mode="rolling"]').click();
  await sleep(320);
  return JSON.stringify({
    title: document.getElementById('stat168Title').textContent,
    total: document.getElementById('stat168').textContent,
    rows: document.querySelectorAll('.week-row').length
  });
})()
