/* Preview helper: show the strict order error + explicit next-day rollover
 * confirmation. Uses a late-evening slot so it does not overlap demo data and
 * the 23h rollover stays within the 24h confirmation limit. */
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
