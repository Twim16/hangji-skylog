/*
 * SkyLog V7 E2E: month grid hover tooltip + click-through day detail.
 *
 * Run (live mode, clean profile):
 *   scripts/capture.mjs --url "http://127.0.0.1:4173/index.html" \
 *     --eval-file tests/e2e-v7.in-page.js --profile <tmp-profile>
 *
 * Fixture: "now" = 2026-12-18 18:00 local.
 *  - Dec 16: real 2h + sim 1h
 *  - Dec 17: sim 1.5h + real 23:00→Dec 18 00:30 (cross-midnight)
 *  - Dec 18: real 1.5h + future plan sim 1h (19:00–20:00)
 *  - Dec 20: future plan real 1h
 *  - Dec 15: empty past day
 */
(async () => {
  const results = [];
  const check = (name, pass, detail) => {
    results.push({ name, pass: Boolean(pass), detail: detail === undefined ? null : detail });
  };
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const q = (selector) => document.querySelector(selector);
  const qa = (selector) => Array.from(document.querySelectorAll(selector));
  const flat = (value) => String(value || '').replace(/\s+/g, ' ').trim();
  const text = (target) => {
    const el = typeof target === 'string' ? q('#' + target) : target;
    return el ? flat(el.textContent) : '';
  };
  const Time = window.SkyLog.Time;
  const app = window.SkyLog.app;
  const store = app.store;
  const T0 = Time.makeLocalDate(2026, 12, 18, 18, 0, 0, 0);
  const at = (day, hour, minute) => Time.makeLocalDate(2026, 12, day, hour, minute, 0, 0);
  const realNow = Date.now;
  const hoverIn = (el) => el.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
  const hoverOut = (el) => el.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse' }));
  const cellFor = (date) => q('#monthDetailGrid .month-cal-cell[data-date="' + date + '"]');
  const tip = () => q('#monthDayTip');
  const tipText = () => flat(tip() && tip().textContent);

  try {
    Date.now = () => T0;
    store.clear();
    store.add({ kind: 'real', start: at(16, 8, 0), shutdown: at(16, 10, 0), takeoff: at(16, 8, 10), landing: at(16, 9, 40) });
    store.add({ kind: 'sim', start: at(16, 14, 0), shutdown: at(16, 15, 0) });
    store.add({ kind: 'sim', start: at(17, 9, 0), shutdown: at(17, 10, 30) });
    store.add({ kind: 'real', start: at(17, 23, 0), shutdown: at(18, 0, 30), takeoff: at(17, 23, 10), landing: at(18, 0, 20) });
    store.add({ kind: 'real', start: at(18, 9, 0), shutdown: at(18, 10, 30), takeoff: at(18, 9, 10), landing: at(18, 10, 20) });
    store.add({ kind: 'sim', start: at(18, 19, 0), shutdown: at(18, 20, 0) });
    store.add({ kind: 'real', start: at(20, 10, 0), shutdown: at(20, 11, 0), takeoff: at(20, 10, 10), landing: at(20, 10, 50) });
    app.refresh();
    await sleep(220);

    // Open (pin) month detail.
    q('#monthToggle').click();
    await sleep(460);
    check(
      'month detail opens with a redesigned day-button grid',
      q('#monthCard').classList.contains('is-open') &&
        cellFor('2026-12-16') &&
        cellFor('2026-12-16').tagName === 'BUTTON' &&
        cellFor('2026-12-16').classList.contains('is-mixed') &&
        Boolean(cellFor('2026-12-16').querySelector('.mc-day')) &&
        Boolean(cellFor('2026-12-16').querySelector('.mc-bar')) &&
        cellFor('2026-12-18').classList.contains('is-today'),
      {
        tag: cellFor('2026-12-16') && cellFor('2026-12-16').tagName,
        cls: cellFor('2026-12-16') && cellFor('2026-12-16').className,
        today: cellFor('2026-12-18') && cellFor('2026-12-18').className
      }
    );

    // ---- Hover Dec 16: real 2h + sim 1h ----
    const c16 = cellFor('2026-12-16');
    hoverIn(c16);
    await sleep(180);
    check(
      'hovering Dec 16 shows a day tooltip with total / real / sim split',
      tip().classList.contains('is-visible') &&
        tipText().includes('12月16日') &&
        tipText().includes('当天飞行') &&
        tipText().includes('03:00') &&
        tipText().includes('真机 02:00') &&
        tipText().includes('模拟机 01:00') &&
        tipText().includes('2 次飞行') &&
        tipText().includes('空中 01:30') &&
        tipText().includes('点击查看当天记录'),
      { tip: tipText(), cellAria: c16.getAttribute('aria-label') }
    );

    // ---- Hover Dec 18 (today): actual 2h + future plan 1h; cross-midnight tail ----
    const c18 = cellFor('2026-12-18');
    hoverIn(c18);
    await sleep(180);
    check(
      'hovering today shows actual totals plus a clearly separated future-plan note',
      tip().classList.contains('is-visible') &&
        tipText().includes('今天已飞') &&
        tipText().includes('02:00') &&
        tipText().includes('真机 02:00') &&
        tipText().includes('模拟机 00:00') &&
        tipText().includes('另有 1 条未来计划 · 01:00（未计入本月）') &&
        tipText().includes('含前一日跨午夜尾段'),
      { tip: tipText() }
    );

    // ---- Hover Dec 20 (future): plan only ----
    const c20 = cellFor('2026-12-20');
    hoverIn(c20);
    await sleep(180);
    check(
      'hovering a future-plan day labels it as a future plan and keeps it out of this month',
      tip().classList.contains('is-visible') &&
        tipText().includes('未来计划') &&
        tipText().includes('01:00') &&
        tipText().includes('真机 01:00') &&
        tipText().includes('1 条计划') &&
        tipText().includes('未来计划，不计入本月'),
      { tip: tipText(), cellAria: c20.getAttribute('aria-label') }
    );

    // ---- Hover Dec 15 (empty past) ----
    hoverIn(cellFor('2026-12-15'));
    await sleep(180);
    check(
      'hovering an empty past day shows a friendly empty tooltip',
      tip().classList.contains('is-visible') && tipText().includes('无飞行记录') && tipText().includes('这一天没有飞行记录'),
      { tip: tipText() }
    );
    hoverOut(cellFor('2026-12-15'));
    await sleep(180);
    check('pointer-out hides the day tooltip', !tip().classList.contains('is-visible'));

    // ---- Click Dec 16 → day detail ----
    c16.click();
    await sleep(500);
    const cards16 = qa('#monthDayView .day-flight-card');
    check(
      'clicking Dec 16 enters a day view with totals and each flight record',
      q('#monthDayView').hidden === false &&
        q('#monthCalView').hidden === true &&
        q('#monthDetail').classList.contains('is-day-view') &&
        text('monthDayTitle') === '12月16日 · 周三' &&
        flat(q('.month-day-summary').textContent).includes('当天飞行03:00') &&
        flat(q('.month-day-summary').textContent).includes('真机02:00') &&
        flat(q('.month-day-summary').textContent).includes('模拟机01:00') &&
        cards16.length === 2 &&
        flat(cards16[0].textContent).includes('真机') &&
        flat(cards16[0].textContent).includes('08:00') &&
        flat(cards16[0].textContent).includes('10:00') &&
        flat(cards16[0].textContent).includes('空中 01:30') &&
        flat(cards16[1].textContent).includes('模拟机') &&
        flat(cards16[1].textContent).includes('14:00') &&
        flat(cards16[1].textContent).includes('15:00') &&
        Boolean(q('#monthDayBack')),
      { title: text('monthDayTitle'), cards: cards16.map((c) => flat(c.textContent)) }
    );

    // ---- Back to calendar ----
    q('#monthDayBack').click();
    await sleep(420);
    check(
      '返回月历 restores the month grid and day buttons',
      q('#monthCalView').hidden === false &&
        q('#monthDayView').hidden === true &&
        !q('#monthDetail').classList.contains('is-day-view') &&
        qa('#monthDetailGrid .month-cal-cell[data-date]').length === 31,
      { calHidden: q('#monthCalView').hidden, dayHidden: q('#monthDayView').hidden }
    );

    // ---- Click Dec 18 (today): actual cards + future plan card + cross-midnight tail ----
    cellFor('2026-12-18').click();
    await sleep(480);
    const cards18 = qa('#monthDayView .day-flight-card');
    check(
      'today detail separates actual flights from the future plan and marks the cross-midnight tail',
      q('#monthDayView').hidden === false &&
        text('monthDayTitle') === '12月18日 · 周五' &&
        flat(q('.month-day-summary').textContent).includes('今天已飞02:00') &&
        flat(q('.month-day-summary').textContent).includes('真机02:00') &&
        flat(q('.month-day-plan-note').textContent).includes('另有 1 条未来计划 · 01:00（未计入本月）') &&
        cards18.length === 3 &&
        cards18.some((c) => flat(c.textContent).includes('跨午夜') && flat(c.textContent).includes('本日计入') && flat(c.textContent).includes('00:00–00:30') && flat(c.textContent).includes('00:30')) &&
        cards18.some((c) => flat(c.textContent).includes('未来计划') && flat(c.textContent).includes('模拟机') && flat(c.textContent).includes('计划01:00')) &&
        cards18[0].classList.contains('is-tail'),
      { summary: flat(q('.month-day-summary') && q('.month-day-summary').textContent), planNote: flat(q('.month-day-plan-note') && q('.month-day-plan-note').textContent), cards: cards18.map((c) => flat(c.textContent)) }
    );

    // ---- Future day (Dec 20) detail ----
    q('#monthDayBack').click();
    await sleep(360);
    cellFor('2026-12-20').click();
    await sleep(460);
    const cards20 = qa('#monthDayView .day-flight-card');
    check(
      'future day detail is labelled as a plan and shows the planned flight without claiming it was flown',
      q('#monthDayView').hidden === false &&
        flat(q('.month-day-head').textContent).includes('未来') &&
        flat(q('.month-day-summary').textContent).includes('计划飞行01:00') &&
        flat(q('.month-day-meta').textContent).includes('1 条计划') &&
        cards20.length === 1 &&
        cards20[0].classList.contains('is-plan') &&
        flat(cards20[0].textContent).includes('未来计划') &&
        flat(cards20[0].textContent).includes('计划01:00') &&
        flat(cards20[0].textContent).includes('到达后计入'),
      { summary: flat(q('.month-day-summary') && q('.month-day-summary').textContent), cards: cards20.map((c) => flat(c.textContent)) }
    );

    // ---- Empty day detail ----
    q('#monthDayBack').click();
    await sleep(360);
    cellFor('2026-12-15').click();
    await sleep(420);
    check(
      'empty day detail has a polished empty state',
      q('#monthDayView').hidden === false &&
        qa('#monthDayView .day-flight-card').length === 0 &&
        flat(q('.month-day-empty').textContent).includes('当天没有飞行记录') &&
        Boolean(q('.month-day-empty-icon svg')),
      { empty: flat(q('.month-day-empty') && q('.month-day-empty').textContent) }
    );

    // ---- Closing the month resets the view; reopening shows the calendar ----
    q('#monthToggle').click();
    await sleep(420);
    q('#monthToggle').click();
    await sleep(420);
    check(
      'closing the month detail resets day view; reopening returns to the calendar',
      q('#monthCard').classList.contains('is-open') &&
        !q('#monthDetail').classList.contains('is-day-view') &&
        q('#monthCalView').hidden === false &&
        q('#monthDayView').hidden === true &&
        qa('#monthDetailGrid .month-cal-cell[data-date]').length === 31,
      { isDayView: q('#monthDetail').classList.contains('is-day-view'), calHidden: q('#monthCalView').hidden }
    );
  } catch (err) {
    results.push({ name: 'unexpected script error', pass: false, detail: String((err && err.stack) || err) });
  } finally {
    Date.now = realNow;
  }

  return JSON.stringify(results, null, 2);
})()
