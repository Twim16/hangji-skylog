/* Preview helper: seed a multi-day fixture, open 任意 24H and leave the
 * calendar visible with yesterday selected. */
(async () => {
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const fixture = await import('./scripts/previews/fixture.js');
  document.getElementById('modeAny').click();
  await sleep(240);
  fixture.seedPreviewData();
  await sleep(240);
  await fixture.selectPreviewDay(-1, { back: true });
  await sleep(260);
  return JSON.stringify({
    title: document.getElementById('calTitle').textContent,
    total: document.getElementById('stat24').textContent,
    range: document.getElementById('range24').textContent
  });
})()
