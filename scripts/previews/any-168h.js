/* Preview helper: seed a multi-day fixture, open 任意 168H, select three days
 * ago as the start day, and show the 8-day view. */
(async () => {
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const fixture = await import('./scripts/previews/fixture.js');
  document.getElementById('modeAny168').click();
  await sleep(260);
  fixture.seedPreviewData();
  await sleep(240);
  await fixture.selectPreviewDay(-3);
  await sleep(300);
  return JSON.stringify({
    total: document.getElementById('stat24').textContent,
    range: document.getElementById('range24').textContent,
    rows: document.querySelectorAll('.v2-five-row').length
  });
})()
