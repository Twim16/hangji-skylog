/* Preview-only fixtures. These run inside the live page via dynamic import
 * from scripts/previews/*.js; they never ship in the app bundle and only touch
 * the in-memory demo store when a preview URL uses ?demo=1. */

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function seedPreviewData() {
  const { Time, app } = window.SkyLog;
  if (!app || !app.store) return false;
  const M = Time.MINUTE_MS;
  const today = Time.startOfDay(Date.now());
  const at = (offset, hour, minute) =>
    Time.addDays(today, offset) + (hour * 60 + minute) * M;
  const now = Time.floorMinute(Date.now());
  const recentEnd = now - 20 * M;
  const recentStart = recentEnd - 170 * M;
  const simEnd = now - 300 * M;
  const simStart = simEnd - 90 * M;

  const rows = [
    // Today: a complete recent flight and a sim flight a few hours earlier.
    {
      kind: 'real',
      start: recentStart,
      takeoff: recentStart + 15 * M,
      landing: recentStart + 150 * M,
      shutdown: recentEnd
    },
    { kind: 'sim', start: simStart, shutdown: simEnd },
    // Yesterday: a full day of mixed records.
    { kind: 'sim', start: at(-1, 9, 10), shutdown: at(-1, 10, 40) },
    {
      kind: 'real',
      start: at(-1, 13, 47),
      takeoff: at(-1, 14, 2),
      landing: at(-1, 16, 17),
      shutdown: at(-1, 16, 37)
    },
    { kind: 'real', start: at(-1, 19, 5), shutdown: at(-1, 20, 35) },
    // Earlier days, enough to fill a 5-day or 8-day strip.
    {
      kind: 'real',
      start: at(-2, 14, 20),
      takeoff: at(-2, 14, 35),
      landing: at(-2, 15, 30),
      shutdown: at(-2, 15, 55)
    },
    { kind: 'sim', start: at(-2, 10, 0), shutdown: at(-2, 11, 20) },
    { kind: 'real', start: at(-3, 15, 0), shutdown: at(-3, 16, 40) },
    { kind: 'sim', start: at(-3, 18, 0), shutdown: at(-3, 19, 0) },
    {
      kind: 'real',
      start: at(-4, 8, 0),
      takeoff: at(-4, 8, 10),
      landing: at(-4, 9, 5),
      shutdown: at(-4, 9, 15)
    },
    // A planned future flight so arbitrary windows can show a "plan" segment.
    {
      kind: 'real',
      start: at(1, 9, 0),
      takeoff: at(1, 9, 15),
      landing: at(1, 10, 45),
      shutdown: at(1, 11, 0)
    }
  ];

  app.store.clear();
  rows.forEach((row) => app.store.add(row));
  app.refresh();
  return true;
}

/** Navigate the open calendar (if needed) and click the cell at today+offset. */
export async function selectPreviewDay(offset, options) {
  const opts = options || {};
  const { Time } = window.SkyLog;
  const target = Time.addDays(Time.startOfDay(Date.now()), offset);
  const iso = Time.formatDateISO(target);
  let cell = document.querySelector('.v2-cal-cell[data-date="' + iso + '"]');
  let guard = 0;
  while (!cell && guard < 2) {
    const prev = document.getElementById('calPrev');
    if (!prev) break;
    prev.click();
    await sleep(260);
    cell = document.querySelector('.v2-cal-cell[data-date="' + iso + '"]');
    guard += 1;
  }
  if (cell) {
    cell.click();
    await sleep(320);
    if (opts.back) {
      document.getElementById('backToCalendar').click();
      await sleep(280);
    }
    return true;
  }
  return false;
}
