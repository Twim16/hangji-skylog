/*
 * SkyLog V3 in-page E2E:
 *  - single active header nav item (form & records sit side by side)
 *  - 7-day card: rolling 168H vs last 7 calendar days, tooltip, detail
 *  - arbitrary 168H explorer: calendar, 8-day rows, minute controls, drag, keyboard
 *  - bottom feedback form (validation + direct in-page send, no mail client)
 *
 * Run through scripts/capture.mjs --eval-file tests/e2e-v3.in-page.js.
 * Time is frozen to 2026-12-16 16:55 local so all fixtures are deterministic.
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
  const text = (id) => ((document.getElementById(id) || {}).textContent || '').trim();
  const app = window.SkyLog.app;
  const store = app.store;
  const Time = window.SkyLog.Time;
  const Calc = window.SkyLog.Calc;
  const realDateNow = Date.now;
  const T0 = Time.makeLocalDate(2026, 12, 16, 16, 55);
  Date.now = () => T0;
  const at = (day, hour, minute) => Time.makeLocalDate(2026, 12, day, hour, minute);
  const over = (el) => el.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
  const out = (el) => el.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse' }));
  const activeNavs = () => qa('.nav-link.is-active').map((link) => link.getAttribute('data-nav'));
  const fiveRowByDate = (label) =>
    qa('.v2-five-row').find((row) => flat(row.querySelector('.five-date b').textContent) === label);
  const weekRows = () => qa('.week-row');

  const dragFrameByFraction = async (fraction) => {
    const frame = q('#windowFrame');
    const track = q('#stripTrack');
    const tr = track.getBoundingClientRect();
    const fr = frame.getBoundingClientRect();
    const startX = fr.left + fr.width / 2;
    const y = fr.top + fr.height / 2;
    frame.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 31, button: 0, clientX: startX, clientY: y }));
    frame.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 31, clientX: startX + tr.width * fraction, clientY: y }));
    frame.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 31, clientX: startX + tr.width * fraction, clientY: y }));
    await sleep(140);
  };

  let records = [];

  try {
    store.clear();
    window.localStorage.removeItem('skylog.feedback.v1');
    window.localStorage.removeItem('skylog.prefs.v1');
    window.localStorage.removeItem('skylog.prefs.v2');

    // Fixtures around T0 = 2026-12-16 16:55.
    const rEarly = store.add({ kind: 'real', start: at(9, 20, 0), takeoff: at(9, 20, 10), landing: at(9, 20, 50), shutdown: at(9, 21, 0) });
    const r8 = store.add({ kind: 'real', start: at(11, 8, 0), takeoff: at(11, 8, 10), landing: at(11, 9, 5), shutdown: at(11, 9, 15) });
    const r7 = store.add({ kind: 'sim', start: at(12, 18, 0), shutdown: at(12, 19, 0) });
    const r6 = store.add({ kind: 'real', start: at(13, 15, 0), shutdown: at(13, 16, 40) });
    const r5 = store.add({ kind: 'sim', start: at(14, 10, 0), shutdown: at(14, 11, 20) });
    const r4 = store.add({ kind: 'real', start: at(15, 14, 20), takeoff: at(15, 14, 35), landing: at(15, 15, 30), shutdown: at(15, 15, 55) });
    const r3 = store.add({ kind: 'real', start: at(15, 19, 5), shutdown: at(15, 20, 35) });
    const r2 = store.add({ kind: 'sim', start: at(16, 9, 10), shutdown: at(16, 10, 40) });
    const r1 = store.add({ kind: 'real', start: at(16, 13, 47), takeoff: at(16, 14, 2), landing: at(16, 16, 17), shutdown: at(16, 16, 37) });
    const fToday = store.add({ kind: 'real', start: at(16, 17, 0), shutdown: at(16, 18, 0) });
    const f1 = store.add({ kind: 'real', start: at(17, 9, 0), takeoff: at(17, 9, 15), landing: at(17, 10, 45), shutdown: at(17, 11, 0) });
    const f2 = store.add({ kind: 'sim', start: at(18, 10, 0), shutdown: at(18, 11, 30) });
    records = [rEarly, r8, r7, r6, r5, r4, r3, r2, r1, fToday, f1, f2];
    app.refresh();
    await sleep(220);

    // ==================================================================
    // 1. Live baseline + 7-day card: defaults to the last 7 calendar days
    // ==================================================================
    check('live 24h baseline', text('stat24') === '05:50' && text('stat24Count') === '3 次飞行 · 空中 02:15', { total: text('stat24'), count: text('stat24Count') });
    check('week card defaults to the last 7 calendar days', text('weekKicker') === 'LAST 7 CALENDAR DAYS' && text('stat168Title') === '最近 7 个日历日' && q('#weekModeSwitch .is-active').getAttribute('data-week-mode') === 'calendar' && text('weekTag') === '7 日' && text('weekBarUnit') === '每日' && text('weekFootMode') === '日历日窗口' && text('dock168Label') === '7 天', { kicker: text('weekKicker'), title: text('stat168Title'), tag: text('weekTag'), unit: text('weekBarUnit'), foot: text('weekFootMode'), dock: text('dock168Label') });
    check('calendar-week total excludes Dec 9 and future plans', text('stat168') === '12:40' && text('stat168Sub') === '8 次飞行 · 空中 04:05' && text('dock168') === '12:40', { total: text('stat168'), sub: text('stat168Sub'), dock: text('dock168') });
    check('calendar-week split is real 08:50 / sim 03:50', flat(q('#split168').innerText).includes('真机 08:50') && flat(q('#split168').innerText).includes('模拟机 03:50'), flat(q('#split168').innerText));
    check('calendar-week range starts six days ago at midnight', text('range168') === '12.10 00:00 → 12.16 16:55', text('range168'));
    const calLabels = [10, 11, 12, 13, 14, 15, 16].map((day) => Time.formatMonthDayDot(at(day, 0, 0)) + ' ' + Time.weekdayCN(at(day, 0, 0)));
    check('calendar rows are seven natural days ending today', weekRows().length === 7 && weekRows().map((row) => flat(row.querySelector('.week-row-dates').textContent)).join('|') === calLabels.join('|'), weekRows().map((row) => flat(row.querySelector('.week-row-dates').textContent)));
    check('calendar row totals match the natural-day buckets', weekRows().map((row) => flat(row.querySelector('.week-row-total').textContent)).join('|') === ['—', '01:15', '01:00', '01:40', '01:20', '03:05', '04:20'].join('|'), weekRows().map((row) => flat(row.querySelector('.week-row-total').textContent)));
    check('calendar rows mark today and draw a now line', qa('.week-row.is-today').length === 1 && qa('.week-row.is-today .week-now').length === 1 && flat(weekRows()[6].querySelector('.week-row-sub').textContent) === '自然日 · 今天', weekRows().map((row) => flat(row.querySelector('.week-row-sub').textContent)));
    check('calendar mode columns follow the selected mode', qa('#bars168 .v2-bar').length === 7 && text('weekDetailKicker') === '7 CALENDAR DAYS · DETAIL' && text('weekDetailTitle') === '逐日飞行时段', { bars: qa('#bars168 .v2-bar').length, kicker: text('weekDetailKicker'), title: text('weekDetailTitle') });

    // Open the detail, inspect the calendar tooltip, then switch to 连续 168H while open.
    q('#weekToggle').click();
    await sleep(380);
    check('calendar detail opens with natural-day hint', q('#weekCard').classList.contains('is-open') && flat(text('weekDetailHint')).includes('自然日（00:00–24:00）') && flat(text('weekDetailHint')).includes('今天只显示已发生部分'), flat(text('weekDetailHint')));
    check('week card range ends at now while its detail is open', flat(text('range168')) === '12.10 00:00 → 12.16 16:55', text('range168'));
    const r1CalSeg = q('.week-seg[data-flight-id="' + r1.id + '"]');
    over(r1CalSeg);
    await sleep(140);
    const calTip = flat(q('#chartTip').innerText);
    check('calendar-week tooltip uses its own context label', q('#chartTip').classList.contains('is-visible') && calTip.includes('7 CALENDAR DAYS') && calTip.includes('真机') && calTip.includes('空中') && !calTip.includes('7 × 24H'), calTip);
    out(r1CalSeg);
    await sleep(220);
    q('.week-mode-btn[data-week-mode="rolling"]').click();
    await sleep(300);
    check('switching to 连续 168H updates the title and card while detail stays open', q('#weekCard').classList.contains('is-open') && text('weekKicker') === 'ROLLING 168 HOURS' && text('stat168Title') === '最近连续 168H' && text('weekTag') === '168H' && text('weekBarUnit') === '每柱 24h' && text('weekFootMode') === '连续窗口' && text('dock168Label') === '168H' && text('stat168') === '13:40' && q('#weekModeSwitch .is-active').getAttribute('data-week-mode') === 'rolling', { title: text('stat168Title'), kicker: text('weekKicker'), tag: text('weekTag'), total: text('stat168'), active: q('#weekModeSwitch .is-active').getAttribute('data-week-mode') });
    check('rolling 168h includes the Dec 9 evening flight and excludes future plans', text('stat168Sub') === '9 次飞行 · 空中 04:45' && flat(q('#split168').innerText).includes('真机 09:50') && flat(q('#split168').innerText).includes('模拟机 03:50') && text('range168') === '12.09 16:55 → 12.16 16:55', { sub: text('stat168Sub'), split: flat(q('#split168').innerText), range: text('range168') });
    check('rolling rows are 24h windows ending now', weekRows().length === 7 && weekRows().every((row) => flat(row.querySelector('.week-row-sub').textContent) === '连续 24h') && flat(weekRows()[6].querySelector('.week-row-dates').textContent).includes('→') && flat(weekRows()[6].querySelector('.week-row-total').textContent) === '05:50', weekRows().map((r) => flat(r.querySelector('.week-row-dates').textContent)));
    check('rolling mode restores the rolling tooltip context', (() => { const seg = q('.week-seg[data-flight-id="' + r1.id + '"]'); if (!seg) return false; return seg.getAttribute('data-context') === 'week'; })());
    check('rolling mode preference is saved as v2', (() => { try { return JSON.parse(window.localStorage.getItem('skylog.prefs.v2')).weekMode === 'rolling'; } catch (err) { return false; } })());
    check('rolling card range starts 168h ago while its detail is open', flat(text('range168')) === '12.09 16:55 → 12.16 16:55', text('range168'));

    // Switch back to calendar days while the detail is open.
    q('.week-mode-btn[data-week-mode="calendar"]').click();
    await sleep(300);
    check('switching back to calendar days keeps the detail open', q('#weekCard').classList.contains('is-open') && text('stat168Title') === '最近 7 个日历日' && text('stat168') === '12:40' && weekRows().every((row) => flat(row.querySelector('.week-row-sub').textContent).includes('自然日')), { open: q('#weekCard').classList.contains('is-open'), title: text('stat168Title'), total: text('stat168') });
    check('calendar mode preference is saved as v2', (() => { try { return JSON.parse(window.localStorage.getItem('skylog.prefs.v2')).weekMode === 'calendar'; } catch (err) { return false; } })());
    q('#weekToggle').click();
    await sleep(280);
    check('week detail closes again', !q('#weekCard').classList.contains('is-open'));

    // ==================================================================
    // 2. Arbitrary 168H: calendar → 8-day rows → minute controls
    // ==================================================================
    q('#modeAny168').click();
    await sleep(320);
    check('任意 168H activates a third mode and resets to the calendar', q('#modeSwitch').getAttribute('data-mode') === 'any168' && q('#modeAny168').getAttribute('aria-pressed') === 'true' && q('#modeAny').getAttribute('aria-pressed') === 'false' && q('#calendarView').hidden === false && q('#fiveView').hidden === true);
    check('任意 168H header copy and calendar hints', text('stat24Title') === '任意连续 168 小时' && text('heroTag') === '月历选日 · 168H 窗口' && text('calSub') === '点选一天作为起点，展开 8 天窗口' && text('calHint').includes('168H 起点') && text('windowFrameLabel') === '168H 选框' && text('frameTag') === '168H', { title: text('stat24Title'), tag: text('heroTag'), calSub: text('calSub'), frameLabel: text('windowFrameLabel') });
    check('任意 168H calendar window is selected day 00:00 → +7 days', text('range24') === '12.16 00:00 → 12.23 00:00' && text('stat24') === '08:50' && text('stat24Count') === '5 次飞行 · 空中 03:45', { range: text('range24'), total: text('stat24'), count: text('stat24Count') });
    check('任意 168H calendar total includes future plans and splits real 05:50 / sim 03:00', flat(q('#heroSplit').innerText).includes('真机 05:50') && flat(q('#heroSplit').innerText).includes('模拟机 03:00'), flat(q('#heroSplit').innerText));
    check('任意 168H calendar marks nine flight days including future plans', qa('.v2-cal-cell.is-marked').length === 9 && qa('.v2-cal-cell.is-selected').map((c) => c.getAttribute('data-date')).join(',') === '2026-12-16', qa('.v2-cal-cell.is-marked').map((c) => c.getAttribute('data-date')));
    check('任意 168H sets body span metadata and keeps the guide card', document.body.getAttribute('data-hero-span') === '168' && getComputedStyle(q('#guideCard')).display === 'flex' && document.body.getAttribute('data-hero-mode') === 'calendar');

    q('.v2-cal-cell.is-selected').click();
    await sleep(300);
    check('any-168 day view renders eight rows and the guide remains', q('#fiveView').hidden === false && qa('.v2-five-row').length === 8 && getComputedStyle(q('#guideCard')).display === 'flex');
    check('any-168 range / selected-day labels', text('fiveRange') === '12.16 – 12.23' && text('fiveSub') === '起始 12.16 周三 · 今天', { range: text('fiveRange'), sub: text('fiveSub') });
    check('any-168 rows: selected start row, today and seven future rows', qa('.v2-five-row.is-selected').length === 1 && qa('.v2-five-row.is-today').length === 1 && qa('.v2-five-row.is-future').length === 7 && fiveRowByDate('12.16').classList.contains('is-selected'), { selected: qa('.v2-five-row.is-selected').length, future: qa('.v2-five-row.is-future').length });
    check('any-168 row totals for 12.16..12.18 include future plans', (() => { const a = fiveRowByDate('12.16'); const b = fiveRowByDate('12.17'); const c = fiveRowByDate('12.18'); return a && b && c && flat(a.querySelector('.five-total b').textContent) === '05:20' && flat(a.querySelector('.five-total-split').textContent).includes('真 03:50') && flat(a.querySelector('.five-total-split').textContent).includes('模 01:30') && flat(b.querySelector('.five-total b').textContent) === '02:00' && flat(c.querySelector('.five-total b').textContent) === '01:30'; })(), ['12.16', '12.17', '12.18'].map((d) => d + ': ' + (fiveRowByDate(d) ? flat(fiveRowByDate(d).textContent) : 'missing')));
    check('any-168 rows after 12.18 are empty future rows', ['12.19', '12.20', '12.21', '12.22', '12.23'].every((d) => { const row = fiveRowByDate(d); return row && row.querySelector('.v2-five-track.is-empty') && flat(row.querySelector('.five-empty-label').textContent).includes('未来') && flat(row.querySelector('.five-total b').textContent) === '—'; }));
    check('any-168 marks future planned segments (today plan + two future days)', qa('.v2-five-seg.is-plan').length === 3 && Boolean(q('.v2-five-seg.is-plan[data-flight-id="' + fToday.id + '"]')) && Boolean(q('.v2-five-seg.is-plan[data-flight-id="' + f1.id + '"]')) && Boolean(q('.v2-five-seg.is-plan[data-flight-id="' + f2.id + '"]')), qa('.v2-five-seg.is-plan').length);
    check('any-168 window frame covers 7 of 8 days and starts at 0', q('#windowFrame').style.left === '0%' && q('#windowFrame').style.width === '87.5%' && q('#windowFrame').getAttribute('aria-valuemin') === '0' && q('#windowFrame').getAttribute('aria-valuemax') === '1440' && q('#windowFrame').getAttribute('aria-valuenow') === '0', { left: q('#windowFrame').style.left, width: q('#windowFrame').style.width, max: q('#windowFrame').getAttribute('aria-valuemax'), now: q('#windowFrame').getAttribute('aria-valuenow') });
    check('any-168 hint says the window ends 12.23 and includes future time', text('windowHint') === '窗尾 12.23 00:00 · 含未来时段', text('windowHint'));
    check('any-168 strip has eight labelled days and four nudge buttons', qa('#stripDays span').length === 8 && getComputedStyle(q('#stripDays')).gridTemplateColumns.split(' ').length === 8 && qa('.window-nudge').length === 4, { labels: qa('#stripDays span').map((s) => flat(s.textContent)), cols: getComputedStyle(q('#stripDays')).gridTemplateColumns, buttons: qa('.window-nudge').length });

    // Nudge controls: +1m and +15m; no total change within the same records.
    q('.window-nudge[data-nudge="1"]').click();
    q('.window-nudge[data-nudge="15"]').click();
    await sleep(160);
    check('nudge buttons move the window by single minutes', text('range24') === '12.16 00:16 → 12.23 00:16' && q('#windowFrame').getAttribute('aria-valuenow') === '16' && text('windowHint') === '窗尾 12.23 00:16 · 含未来时段' && text('stat24') === '08:50', { range: text('range24'), now: q('#windowFrame').getAttribute('aria-valuenow'), hint: text('windowHint') });

    // Keyboard: Shift+Arrow = 15 min; Home/End; PageDown = 1h; Arrow = 1 min.
    q('#windowFrame').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', shiftKey: true, bubbles: true }));
    await sleep(90);
    check('Shift+ArrowLeft nudges by 15 minutes', text('range24') === '12.16 00:01 → 12.23 00:01' && q('#windowFrame').getAttribute('aria-valuenow') === '1', { range: text('range24'), now: q('#windowFrame').getAttribute('aria-valuenow') });
    q('#windowFrame').dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    await sleep(90);
    check('Home resets the any-168 start to the selected day', text('range24') === '12.16 00:00 → 12.23 00:00' && q('#windowFrame').getAttribute('aria-valuenow') === '0');
    q('#windowFrame').dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true }));
    await sleep(90);
    check('PageDown moves the any-168 start by one hour', text('range24') === '12.16 01:00 → 12.23 01:00' && q('#windowFrame').getAttribute('aria-valuenow') === '60', text('range24'));
    q('#windowFrame').dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    await sleep(100);
    check('End reaches the last possible 168H window (start 12.17 00:00)', text('range24') === '12.17 00:00 → 12.24 00:00' && q('#windowFrame').getAttribute('aria-valuenow') === '1440' && text('windowHint') === '窗尾 12.24 00:00 · 含未来时段', { range: text('range24'), now: q('#windowFrame').getAttribute('aria-valuenow'), hint: text('windowHint') });
    check('End window counts the two future plans but not today’s future plan', text('stat24') === '03:30' && text('stat24Count') === '2 次飞行 · 空中 01:30' && flat(q('#heroSplit').innerText).includes('真机 02:00') && flat(q('#heroSplit').innerText).includes('模拟机 01:30'), { total: text('stat24'), count: text('stat24Count'), split: flat(q('#heroSplit').innerText) });
    q('#windowFrame').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    await sleep(80);
    check('ArrowLeft nudges any-168 by 1 minute', text('range24') === '12.16 23:59 → 12.23 23:59', text('range24'));

    // Drag the 168H frame by 12 hours (1/16 of the 8-day strip).
    q('#windowFrame').dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    await sleep(90);
    await dragFrameByFraction(12 / 192); // 12h / (8*24h) = 1/16
    check('dragging the 168H frame 12h changes the window and total', text('range24') === '12.16 12:00 → 12.23 12:00' && q('#windowFrame').getAttribute('aria-valuenow') === '720' && text('stat24') === '07:20' && text('stat24Count') === '4 次飞行 · 空中 03:45', { range: text('range24'), now: q('#windowFrame').getAttribute('aria-valuenow'), total: text('stat24'), count: text('stat24Count') });
    check('dragged 168H window counts future plans and splits real 05:50 / sim 01:30', flat(q('#heroSplit').innerText).includes('真机 05:50') && flat(q('#heroSplit').innerText).includes('模拟机 01:30') && text('windowHint') === '窗尾 12.23 12:00 · 含未来时段', { split: flat(q('#heroSplit').innerText), hint: text('windowHint') });

    // Day navigation in any-168 resets to that day's natural 7-day window.
    q('#dayNext').click();
    await sleep(220);
    check('any-168 next day selects 12.17 and its default window', qa('.v2-five-row.is-selected .five-date b').map((el) => flat(el.textContent)).join(',') === '12.17' && text('stat24') === '03:30' && text('range24') === '12.17 00:00 → 12.24 00:00' && text('fiveRange') === '12.17 – 12.24' && qa('.v2-five-row').length === 8, { selected: qa('.v2-five-row.is-selected .five-date b').map((el) => flat(el.textContent)), total: text('stat24'), range: text('range24'), rows: qa('.v2-five-row').length });
    q('#dayToday').click();
    await sleep(220);
    check('any-168 今天 returns to today and its 168H window', qa('.v2-five-row.is-selected .five-date b').map((el) => flat(el.textContent)).join(',') === '12.16' && text('stat24') === '08:50' && text('range24') === '12.16 00:00 → 12.23 00:00', { selected: qa('.v2-five-row.is-selected .five-date b').map((el) => flat(el.textContent)), total: text('stat24'), range: text('range24') });

    q('#backToCalendar').click();
    await sleep(200);
    check('any-168 back to calendar keeps the start day and 168H total', q('#calendarView').hidden === false && qa('.v2-cal-cell.is-selected').map((c) => c.getAttribute('data-date')).join(',') === '2026-12-16' && text('stat24') === '08:50');
    q('#modeAny').click();
    await sleep(220);
    check('switching any-168 → any-24 resets to today’s natural day and includes today’s future plan', text('stat24Title') === '任意连续 24 小时' && text('range24') === '12.16 00:00 → 12.17 00:00' && text('stat24') === '05:20' && text('stat24Count') === '3 次飞行 · 空中 02:15' && text('calSub') === '点选一天，展开前后 5 天', { total: text('stat24'), count: text('stat24Count'), range: text('range24') });
    q('#modeAny168').click();
    await sleep(220);
    check('switching any-24 → any-168 resets to the calendar today', q('#calendarView').hidden === false && text('range24') === '12.16 00:00 → 12.23 00:00' && text('stat24') === '08:50');
    q('#modeLive').click();
    await sleep(220);
    check('live mode restores rolling 24h and calendar-week totals', text('stat24Title') === '最近连续 24 小时' && text('stat24') === '05:50' && text('stat168') === '12:40' && q('#updatedAt').hidden === false && text('calSub') === '点选一天，展开前后 5 天', { total: text('stat24'), w168: text('stat168') });

﻿    // ==================================================================
    // 3. Feedback form: direct in-page send (no mail client handoff)
    // ==================================================================
    const realFetch = window.fetch;
    const feedbackCalls = [];
    let resolveFeedback = null;
    window.SKYLOG_FEEDBACK_ENDPOINT = 'https://formspree.io/f/feedback-e2e-test';
    window.fetch = function (url, options) {
      if (String(url).indexOf('https://formspree.io/f/feedback-e2e-test') === 0) {
        feedbackCalls.push({ url: String(url), options: options, body: JSON.parse(options.body) });
        return new Promise(function (resolve) {
          resolveFeedback = function () {
            resolve({
              ok: true,
              status: 200,
              json: function () {
                return Promise.resolve({ ok: true, next: null });
              }
            });
          };
        });
      }
      return realFetch.apply(this, arguments);
    };

    check('feedback UI promises direct send and has no mail-client controls', flat(q('.feedback-sub').textContent).includes('直接发送') && flat(q('.feedback-note').textContent).includes('直接送达') && !q('#feedbackPrepared') && !q('#feedbackMailBtn') && !q('#feedbackCopyBtn') && !q('#feedbackQqBtn') && qa('#feedback a[href^="mailto:"]').length === 0 && !flat(q('#feedback').textContent).includes('打开 QQ 邮箱') && !flat(q('#feedback').textContent).includes('本机已保存'), { sub: flat(q('.feedback-sub').textContent), note: flat(q('.feedback-note').textContent) });

    q('#feedbackSubmit').click();
    await sleep(120);
    check('feedback rejects an empty message locally', q('#feedbackError').hidden === false && text('feedbackError').includes('请先写下') && q('#feedbackText').getAttribute('aria-invalid') === 'true' && document.activeElement === q('#feedbackText') && feedbackCalls.length === 0, { error: text('feedbackError'), calls: feedbackCalls.length });

    q('#feedbackText').value = '希望增加数据导出，换设备时方便迁移。';
    q('#feedbackText').dispatchEvent(new Event('input', { bubbles: true }));
    q('#feedbackContact').value = 'pilot@example.com';
    check('feedback character counter tracks input', text('feedbackChars') === '18 / 1200', text('feedbackChars'));

    q('#feedbackText').value = '   ';
    q('#feedbackSubmit').click();
    await sleep(100);
    check('feedback rejects whitespace-only messages without sending', q('#feedbackError').hidden === false && text('feedbackError').includes('请先写下') && feedbackCalls.length === 0, { error: text('feedbackError'), calls: feedbackCalls.length });

    q('#feedbackText').value = '希望增加数据导出，换设备时方便迁移。';
    q('#feedbackText').dispatchEvent(new Event('input', { bubbles: true }));
    q('#feedbackContact').value = 'pilot@example.com';
    q('#feedbackSubmit').click();
    await sleep(120);
    check('submitting shows a sending state and disables the button', q('#feedbackSubmit').disabled === true && flat(q('#feedbackSubmit').textContent).includes('发送中') && q('#feedbackForm').getAttribute('aria-busy') === 'true' && q('#feedbackError').hidden === true && feedbackCalls.length === 1, { disabled: q('#feedbackSubmit').disabled, label: flat(q('#feedbackSubmit').textContent), calls: feedbackCalls.length });

    const sentCall = feedbackCalls[0] || { url: '', options: {}, body: {} };
    const sentHeaders = sentCall.options.headers || {};
    check('feedback POSTs JSON to the configured relay endpoint', sentCall.url === 'https://formspree.io/f/feedback-e2e-test' && sentCall.options.method === 'POST' && sentHeaders['Content-Type'] === 'application/json' && sentHeaders.Accept === 'application/json', { url: sentCall.url, method: sentCall.options.method, headers: sentHeaders });
    check('feedback payload carries the message, contact and reply-to', sentCall.body.message === '希望增加数据导出，换设备时方便迁移。' && sentCall.body.contact === 'pilot@example.com' && sentCall.body.email === 'pilot@example.com' && sentCall.body.subject === '航迹 SkyLog 反馈' && typeof sentCall.body.submittedAt === 'string' && sentCall.body.submittedAt.length > 0 && typeof sentCall.body.page === 'string' && sentCall.body.page.indexOf('http') === 0 && sentCall.body._gotcha === '', sentCall.body);

    if (resolveFeedback) resolveFeedback();
    await sleep(220);
    check('success shows the sent status, restores the button and clears the form', flat(text('feedbackStatus')).includes('已发送') && q('#feedbackError').hidden === true && q('#feedbackText').value === '' && q('#feedbackContact').value === '' && text('feedbackChars') === '0 / 1200' && q('#feedbackSubmit').disabled === false && flat(q('#feedbackSubmit').textContent) === '提交反馈' && q('#feedbackForm').getAttribute('aria-busy') === null, { status: text('feedbackStatus'), disabled: q('#feedbackSubmit').disabled, chars: text('feedbackChars') });
    check('success leaves no local feedback copy and offers no mail fallback', window.localStorage.getItem('skylog.feedback.v1') === null && !q('#feedbackPrepared') && qa('#feedback a[href^="mailto:"]').length === 0 && !flat(q('#feedback').textContent).includes('打开 QQ 邮箱'), { stored: window.localStorage.getItem('skylog.feedback.v1') });

    window.fetch = function () {
      return Promise.reject(new Error('network down'));
    };
    q('#feedbackText').value = '网络失败时请不要丢掉我写的内容。';
    q('#feedbackText').dispatchEvent(new Event('input', { bubbles: true }));
    q('#feedbackContact').value = 'WeChat: pilot';
    q('#feedbackSubmit').click();
    await sleep(240);
    check('failed send reports the error and keeps typed content', q('#feedbackError').hidden === false && text('feedbackError').includes('发送失败') && text('feedbackError').includes('内容还在') && q('#feedbackStatus').textContent === '' && q('#feedbackText').value === '网络失败时请不要丢掉我写的内容。' && q('#feedbackContact').value === 'WeChat: pilot' && text('feedbackChars') === '16 / 1200' && q('#feedbackSubmit').disabled === false && flat(q('#feedbackSubmit').textContent) === '提交反馈' && q('#feedbackForm').getAttribute('aria-busy') === null && qa('#feedback a[href^="mailto:"]').length === 0, { error: text('feedbackError'), value: q('#feedbackText').value, disabled: q('#feedbackSubmit').disabled });

    const callsBeforeHoneypot = feedbackCalls.length;
    q('#feedbackGotcha').value = 'i-am-a-bot';
    q('#feedbackText').value = '机器人填充的测试内容';
    q('#feedbackText').dispatchEvent(new Event('input', { bubbles: true }));
    q('#feedbackSubmit').click();
    await sleep(140);
    check('the hidden honeypot silently swallows bot submissions', feedbackCalls.length === callsBeforeHoneypot && flat(text('feedbackStatus')).includes('已发送') && q('#feedbackText').value === '' && q('#feedbackGotcha').value === '', { calls: feedbackCalls.length, before: callsBeforeHoneypot, status: text('feedbackStatus') });
    window.fetch = realFetch;
    delete window.SKYLOG_FEEDBACK_ENDPOINT;

    // ==================================================================
    // 4. Header nav: single active item and click intent
    // ==================================================================
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
    document.documentElement.style.scrollBehavior = 'auto';
    window.scrollTo(0, 0);
    await sleep(450);
    check('nav starts with only overview active', activeNavs().join(',') === 'overview' && qa('.nav-link[aria-current="true"]').length === 1, activeNavs());
    window.scrollTo(0, q('#new-log').offsetTop - 180);
    await sleep(350);
    check('scrolling to the side-by-side workspace activates exactly one nav item', activeNavs().length === 1 && (activeNavs()[0] === 'new-log' || activeNavs()[0] === 'records'), activeNavs());
    q('.nav-link[data-nav="records"]').click();
    await sleep(450);
    check('clicking 飞行记录 highlights only 飞行记录', activeNavs().join(',') === 'records' && qa('.nav-link[aria-current="true"]').length === 1, activeNavs());
    q('.nav-link[data-nav="new-log"]').click();
    await sleep(450);
    check('clicking 新增记录 highlights only 新增记录', activeNavs().join(',') === 'new-log' && qa('.nav-link[aria-current="true"]').length === 1, activeNavs());
    q('.nav-link[data-nav="overview"]').click();
    await sleep(500);
    check('clicking 总览 highlights only 总览', activeNavs().join(',') === 'overview' && qa('.nav-link[aria-current="true"]').length === 1, { active: activeNavs(), scrollY: window.scrollY });
    window.scrollTo(0, document.documentElement.scrollHeight);
    await sleep(350);
    check('reading the feedback/footer leaves no misleading nav item active', activeNavs().length <= 1 && qa('.nav-link.is-active').length <= 1, activeNavs());
  } catch (err) {
    results.push({ name: 'V3 E2E harness completed', pass: false, detail: String((err && err.stack) || err) });
  } finally {
    Date.now = realDateNow;
  }

  const passed = results.filter((item) => item.pass).length;
  const failed = results.length - passed;
  return {
    summary: { passed, failed, total: results.length },
    failures: results.filter((item) => !item.pass),
    results
  };
})();
