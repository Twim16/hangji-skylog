/* Preview helper: show the strict order error + explicit next-day rollover
 * confirmation. Clear the demo records first so the 23:00 → 22:00 (23h)
 * example is never blocked by a nearby demo flight, regardless of the time of
 * day the preview is generated. */
(async () => {
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const set = (id, value) => {
    const el = document.getElementById(id);
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  };
  ['start', 'takeoff', 'landing', 'shutdown'].forEach((key) => {
    set(key + 'Time', '');
    set(key + 'Date', '');
  });
  window.SkyLog.app.store.clear();
  window.SkyLog.app.refresh();
  await sleep(140);
  document.getElementById('new-log').scrollIntoView({ block: 'start' });
  await sleep(240);
  set('startTime', '23:00');
  set('shutdownTime', '22:00');
  await sleep(160);
  document.getElementById('saveBtn').click();
  await sleep(320);
  return JSON.stringify({
    error: document.getElementById('formError').textContent,
    prompt: document.getElementById('rolloverText').textContent,
    shown: !document.getElementById('rolloverPrompt').hidden
  });
})()
