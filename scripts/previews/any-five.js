/* Preview helper: seed a multi-day demo fixture, open 任意 24H, select
 * yesterday (rich rows on both sides) and show the 5-day range. */
(async () => {
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const fixture = await import('./scripts/previews/fixture.js');
  document.getElementById('modeAny').click();
  await sleep(240);
  fixture.seedPreviewData();
  await sleep(240);
  await fixture.selectPreviewDay(-1);
  await sleep(260);
  return JSON.stringify({
    total: document.getElementById('stat24').textContent,
    range: document.getElementById('range24').textContent,
    rows: Array.from(document.querySelectorAll('.v2-five-row')).map((row) =>
      row.textContent.replace(/\s+/g, ' ').trim()
    )
  });
})()
