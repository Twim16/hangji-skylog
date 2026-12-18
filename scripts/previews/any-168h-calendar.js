/* Preview helper: seed a multi-day fixture, open 任意 168H calendar and leave
 * three days ago selected as the start day. */
(async () => {
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const fixture = await import('./scripts/previews/fixture.js');
  document.getElementById('modeAny168').click();
  await sleep(260);
  fixture.seedPreviewData();
  await sleep(240);
  await fixture.selectPreviewDay(-3, { back: true });
  await sleep(300);
  return JSON.stringify({
    title: document.getElementById('stat24Title').textContent,
    total: document.getElementById('stat24').textContent,
    range: document.getElementById('range24').textContent,
    cal: document.getElementById('calTitle').textContent
  });
})()
