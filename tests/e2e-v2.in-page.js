/*
 * SkyLog V2 in-page E2E: record types, pair validation, split stats,
 * arbitrary 24h explorer (calendar → five rows → draggable 24h window),
 * future plans and type-aware tooltips.
 *
 * Run through scripts/capture.mjs --eval-file tests/e2e-v2.in-page.js.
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
  const setTime = (key, value) => {
    const el = document.getElementById(key + 'Time');
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const save = async () => {
    q('#saveBtn').click();
    await sleep(250);
  };
  const resetForm = () => {
    q('#formSecondary').click();
  };
  const over = (el) => el.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
  const out = (el) => el.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse' }));
  const rowByStart = (id) => qa('#recordsList .record').find((row) => row.getAttribute('data-id') === id);
  const fiveRowByDate = (label) =>
    qa('.v2-five-row').find((row) => flat(row.querySelector('.five-date b').textContent) === label);

  // Pointer-drag the 24h window frame by a fraction of the 5-day strip width.
  const dragFrameByFraction = async (fraction) => {
    const frame = q('#windowFrame');
    const track = q('#stripTrack');
    const tr = track.getBoundingClientRect();
    const fr = frame.getBoundingClientRect();
    const startX = fr.left + fr.width / 2;
    const y = fr.top + fr.height / 2;
    frame.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 21, button: 0, clientX: startX, clientY: y }));
    frame.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 21, clientX: startX + tr.width * fraction, clientY: y }));
    frame.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 21, clientX: startX + tr.width * fraction, clientY: y }));
    await sleep(120);
  };

  let controlled = [];

  try {
    window.SkyLog.app.refresh();
    await sleep(150);

    // ==================================================================
    // 1. Form: real minimal, pair validation, real complete, simulator
    // ==================================================================
    store.clear();
    q('#tabReal').click();
    resetForm();
    await sleep(120);
    check('form starts in real mode', q('#new-log').getAttribute('data-type') === 'real');
    check('real mode shows the optional air rows', q('.event-row[data-event="takeoff"]').getBoundingClientRect().height > 0);

    setTime('start', '13:47');
    setTime('shutdown', '16:37');
    await sleep(80);
    check('minimal real: flight time computed', text('flightTime') === '02:50', text('flightTime'));
    check('minimal real: air time is not computed', text('airTime') === '--:--' && q('#airCard').classList.contains('is-unset'));
    check('minimal real: note explains no air time', text('computedNote').includes('未记录空中时间'), text('computedNote'));
    await save();
    check('minimal real saved exactly once', store.getRecords().length === 1, store.getRecords().length);
    const minimalSaved = store.getRecords()[0];
    check('minimal real: kind=real and no air timestamps', minimalSaved.kind === 'real' && minimalSaved.takeoff === undefined && minimalSaved.landing === undefined, minimalSaved);
    check('minimal real: flight 170 / air 0', Calc.durationsOf(minimalSaved).flightMinutes === 170 && Calc.durationsOf(minimalSaved).airMinutes === 0, Calc.durationsOf(minimalSaved));
    check('minimal real row shows type and no air duration', (() => { const row = rowByStart(minimalSaved.id); return row && row.querySelector('.record-type.real') && row.querySelector('.record-kind-note').textContent.includes('仅开关车') && !row.querySelector('.record-dur.is-air'); })());
    check('minimal real counts only flight time in 24h split', text('heroSplit').includes('真机') && text('heroSplit').includes('02:50') && text('heroSplit').includes('模拟机') && text('stat24') === '02:50', { split: flat(q('#heroSplit').innerText), stat24: text('stat24') });

    // Pair validation: takeoff present, landing missing.
    setTime('start', '07:00');
    setTime('takeoff', '07:10');
    setTime('shutdown', '08:00');
    await sleep(80);
    check('pair missing shows the computed rule note before submit', text('computedNote').includes('成对填写'), text('computedNote'));
    await save();
    check('pair missing blocks the save', store.getRecords().length === 1, store.getRecords().length);
    check('pair missing error names landing', !q('#formError').hidden && q('#formError').textContent.includes('落地') && q('#formError').textContent.includes('成对'), q('#formError').textContent);
    check('pair missing marks the landing row', q('.event-row[data-event="landing"]').classList.contains('has-error'));
    check('pair missing focuses landing', document.activeElement === q('#landingTime'), document.activeElement && document.activeElement.id);
    check('pair missing still previews flight time', text('flightTime') === '01:00', text('flightTime'));

    setTime('landing', '07:40');
    await sleep(80);
    check('pair filled clears the error', q('#formError').hidden === true);
    check('pair filled computes air time', text('airTime') === '00:30', text('airTime'));
    await save();
    check('pair filled saves a complete real record', store.getRecords().length === 2);
    const completeSaved = store.getRecords().find((record) => record.id !== minimalSaved.id);
    check('complete real: air 30 and flight 60', completeSaved.kind === 'real' && Calc.durationsOf(completeSaved).airMinutes === 30 && Calc.durationsOf(completeSaved).flightMinutes === 60, Calc.durationsOf(completeSaved));
    check('complete real row shows air duration', (() => { const row = rowByStart(completeSaved.id); return row && row.querySelector('.record-type.real') && row.querySelector('.record-dur.is-air') && row.querySelector('.record-kind-note').textContent.includes('完整记录'); })());

    // Simulator mode.
    q('#tabSim').click();
    await sleep(100);
    check('sim tab switches form type', q('#new-log').getAttribute('data-type') === 'sim');
    check('sim hides takeoff/landing rows', getComputedStyle(q('.event-row[data-event="takeoff"]')).display === 'none' && getComputedStyle(q('.event-row[data-event="landing"]')).display === 'none');
    check('sim hides the air computed card', getComputedStyle(q('#airCard')).display === 'none');
    check('sim hint explains all time is flight', text('formHint').includes('模拟机只记录开车与关车') && text('formHint').includes('不计空中时间'), text('formHint'));
    setTime('start', '09:10');
    setTime('shutdown', '10:40');
    await sleep(80);
    check('sim computes flight time only', text('flightTime') === '01:30', text('flightTime'));
    await save();
    check('sim record saved', store.getRecords().length === 3, store.getRecords().length);
    const simSaved = store.getRecords().find((record) => record.kind === 'sim');
    check('sim record has no air timestamps', Boolean(simSaved) && simSaved.kind === 'sim' && simSaved.takeoff === undefined && simSaved.landing === undefined);
    check('sim row shows the sim badge and no air duration', (() => { const row = rowByStart(simSaved.id); return row && row.querySelector('.record-type.sim') && row.querySelector('.record-kind-note').textContent.includes('不计空中') && !row.querySelector('.record-dur.is-air'); })());
    check('sim row flight duration is shown', (() => { const row = rowByStart(simSaved.id); return row && row.querySelector('.record-dur.is-flight b').textContent.trim() === '01:30'; })());
    check('24h total combines real + sim', text('stat24') === '05:20' && text('stat24Count').includes('3 次飞行') && text('stat24Count').includes('空中 00:30'), { total: text('stat24'), count: text('stat24Count') });
    check('hero split matches real 03:50 / sim 01:30', flat(q('#heroSplit').innerText).includes('真机 03:50') && flat(q('#heroSplit').innerText).includes('模拟机 01:30'), flat(q('#heroSplit').innerText));
    check('168h and month splits are shown', flat(q('#split168').innerText).includes('真机 03:50') && flat(q('#split168').innerText).includes('模拟机 01:30') && flat(q('#splitMonth').innerText).includes('真机 03:50') && flat(q('#splitMonth').innerText).includes('模拟机 01:30'));
    check('timeline uses real and sim colours', qa('#timeline24 .timeline-segment').length === 3 && Boolean(q('#timeline24 .timeline-segment.real')) && Boolean(q('#timeline24 .timeline-segment.sim')));
    check('168 bars use stacked real/sim segments', Boolean(q('#bars168 .b-real')) && Boolean(q('#bars168 .b-sim')));

    // Editing a simulator record keeps the type and previews flight time only.
    rowByStart(simSaved.id).querySelector('[data-action="edit"]').click();
    await sleep(180);
    check('editing a sim record opens sim mode', q('#new-log').classList.contains('is-editing') && q('#new-log').getAttribute('data-type') === 'sim' && getComputedStyle(q('.event-row[data-event="takeoff"]')).display === 'none');
    check('editing a sim record fills its flight', q('#startTime').value === '09:10' && q('#shutdownTime').value === '10:40' && text('flightTime') === '01:30');
    check('editing keeps the edit save label', text('saveBtnText') === '保存修改', text('saveBtnText'));
    resetForm();
    await sleep(140);
    check('cancelling edit exits edit mode', !q('#new-log').classList.contains('is-editing') && q('#startTime').value === '');
    q('#tabReal').click();
    await sleep(80);

    // ==================================================================
    // 2. Arbitrary 24h explorer with a controlled record set
    // ==================================================================
    store.clear();
    q('#tabReal').click();
    resetForm();
    const r1 = store.add({ kind: 'real', start: at(16, 13, 47), takeoff: at(16, 14, 2), landing: at(16, 16, 17), shutdown: at(16, 16, 37) });
    const r2 = store.add({ kind: 'sim', start: at(16, 9, 10), shutdown: at(16, 10, 40) });
    const r3 = store.add({ kind: 'real', start: at(15, 19, 5), shutdown: at(15, 20, 35) });
    const r4 = store.add({ kind: 'real', start: at(15, 14, 20), takeoff: at(15, 14, 35), landing: at(15, 15, 30), shutdown: at(15, 15, 55) });
    const r5 = store.add({ kind: 'sim', start: at(14, 10, 0), shutdown: at(14, 11, 20) });
    const r6 = store.add({ kind: 'real', start: at(13, 15, 0), shutdown: at(13, 16, 40) });
    const r7 = store.add({ kind: 'sim', start: at(12, 18, 0), shutdown: at(12, 19, 0) });
    const r8 = store.add({ kind: 'real', start: at(11, 8, 0), takeoff: at(11, 8, 10), landing: at(11, 9, 5), shutdown: at(11, 9, 15) });
    const f1 = store.add({ kind: 'real', start: at(17, 9, 0), takeoff: at(17, 9, 15), landing: at(17, 10, 45), shutdown: at(17, 11, 0) });
    const f2 = store.add({ kind: 'sim', start: at(18, 10, 0), shutdown: at(18, 11, 30) });
    controlled = [r1, r2, r3, r4, r5, r6, r7, r8, f1, f2];
    app.refresh();
    await sleep(200);

    // Live mode keeps future plans out of the rolling windows.
    check('live 24h uses elapsed records only', text('stat24') === '05:50', text('stat24'));
    check('live 168h / month exclude future plans', text('stat168') === '12:40' && text('statMonth') === '12:40', { w168: text('stat168'), month: text('statMonth') });
    check('live 168h split is real 08:50 / sim 03:50', flat(q('#split168').innerText).includes('真机 08:50') && flat(q('#split168').innerText).includes('模拟机 03:50'), flat(q('#split168').innerText));
    check('live 168h air is 04:05', text('stat168Sub').includes('空中 04:05'), text('stat168Sub'));
    check('month strip uses real and sim colour segments', Boolean(q('#monthStrip .m-real')) && Boolean(q('#monthStrip .m-sim')), { real: qa('#monthStrip .m-real').length, sim: qa('#monthStrip .m-sim').length });

    // The existing 7-day hover detail also carries type colours and split totals.
    q('.week-mode-btn[data-week-mode="rolling"]').click();
    await sleep(280);
    q('#weekToggle').click();
    await sleep(380);
    check('168 detail opens and uses both colours', q('#weekCard').classList.contains('is-open') && Boolean(q('.week-seg.real')) && Boolean(q('.week-seg.sim')), { open: q('#weekCard').classList.contains('is-open'), real: qa('.week-seg.real').length, sim: qa('.week-seg.sim').length });
    check('168 detail row total and split agree with the bucket', (() => { const rows = qa('.week-row'); const last = rows[rows.length - 1]; return last && flat(last.querySelector('.week-row-total').textContent) === '05:50' && flat(last.querySelector('.week-row-split').textContent).includes('真 04:20') && flat(last.querySelector('.week-row-split').textContent).includes('模 01:30'); })(), qa('.week-row').length ? flat(qa('.week-row')[6].textContent) : null);
    q('#weekToggle').click();
    await sleep(320);

    // Toggle to arbitrary mode → calendar with today selected.
    q('#modeAny').click();
    await sleep(180);
    check('toggle shows the arbitrary calendar', !q('#anyPanel').hidden && !q('#livePanel').hidden === false && q('#calendarView').hidden === false && q('#fiveView').hidden === true);
    check('toggle updates title / range / updated label', text('stat24Title') === '任意连续 24 小时' && text('range24') === '12.16 00:00 → 12.17 00:00' && text('heroUpdatedLabel') === '选日即更新', { title: text('stat24Title'), range: text('range24'), label: text('heroUpdatedLabel') });
    check('toggle hides updatedAt in arbitrary mode', q('#updatedAt').hidden === true);
    check('toggle activates the any pill', q('#modeAny').classList.contains('is-active') && q('#modeAny').getAttribute('aria-pressed') === 'true' && q('#modeSwitch').getAttribute('data-mode') === 'any');
    check('calendar month title and 35 cells', text('calTitle') === '2026 年 12 月' && qa('.v2-cal-cell').length === 35, { title: text('calTitle'), cells: qa('.v2-cal-cell').length });
    check('calendar marks 8 days with flights (including future plans)', qa('.v2-cal-cell.is-marked').length === 8, qa('.v2-cal-cell.is-marked').map((c) => c.getAttribute('data-date')));
    check('calendar selected/today is 2026-12-16', qa('.v2-cal-cell.is-selected').map((c) => c.getAttribute('data-date')).join(',') === '2026-12-16' && q('#updatedAt').hidden === true);
    check('future planned days are marked and have marks', (() => { const d17 = q('.v2-cal-cell[data-date="2026-12-17"]'); const d18 = q('.v2-cal-cell[data-date="2026-12-18"]'); return d17.classList.contains('is-marked') && d17.querySelector('.cal-marks .real') && d18.classList.contains('is-marked') && d18.querySelector('.cal-marks .sim'); })());
    check('guide card is visible in arbitrary mode', getComputedStyle(q('#guideCard')).display === 'flex' && document.body.getAttribute('data-hero-mode') === 'calendar');
    check('calendar natural day total is 04:20', text('stat24') === '04:20' && text('stat24Count') === '2 次飞行 · 空中 02:15', { total: text('stat24'), count: text('stat24Count') });
    check('calendar natural day split is real 02:50 / sim 01:30', flat(q('#heroSplit').innerText).includes('真机 02:50') && flat(q('#heroSplit').innerText).includes('模拟机 01:30'), flat(q('#heroSplit').innerText));

    // Click today → five rows, 24h window and future rows.
    q('.v2-cal-cell.is-selected').click();
    await sleep(180);
    check('clicking a day opens the five-row view', q('#fiveView').hidden === false && q('#calendarView').hidden === true && qa('.v2-five-row').length === 5, qa('.v2-five-row').length);
    check('five-row view promotes the selected window range', q('.hero-range').classList.contains('is-window') && text('heroRangeLabel') === '选框区间' && parseFloat(getComputedStyle(q('#range24')).fontSize) >= 14 && Number(getComputedStyle(q('#range24')).fontWeight) >= 600, { label: text('heroRangeLabel'), size: getComputedStyle(q('#range24')).fontSize, weight: getComputedStyle(q('#range24')).fontWeight, range: text('range24') });
    check('five-day range is selected day ±2', text('fiveRange') === '12.14 – 12.18' && text('fiveSub').includes('选中 12.16 周三') && text('fiveSub').includes('今天'), { range: text('fiveRange'), sub: text('fiveSub') });
    check('selected row and two future rows are present', qa('.v2-five-row.is-selected').length === 1 && qa('.v2-five-row.is-today').length === 1 && qa('.v2-five-row.is-future').length === 2, { selected: qa('.v2-five-row.is-selected').length, future: qa('.v2-five-row.is-future').length });
    check('row totals for 12.16 are 04:20 with a real/sim split', (() => { const row = fiveRowByDate('12.16'); return row && flat(row.querySelector('.five-total b').textContent) === '04:20' && flat(row.querySelector('.five-total-split').textContent).includes('真 02:50') && flat(row.querySelector('.five-total-split').textContent).includes('模 01:30'); })(), fiveRowByDate('12.16') && flat(fiveRowByDate('12.16').textContent));
    check('future rows show plans: 12.17 real 02:00, 12.18 sim 01:30', (() => { const a = fiveRowByDate('12.17'); const b = fiveRowByDate('12.18'); return a && b && flat(a.querySelector('.five-total b').textContent) === '02:00' && flat(a.querySelector('.five-total-split').textContent).includes('真 02:00') && flat(b.querySelector('.five-total b').textContent) === '01:30' && flat(b.querySelector('.five-total-split').textContent).includes('模 01:30'); })(), { r17: fiveRowByDate('12.17') && flat(fiveRowByDate('12.17').textContent), r18: fiveRowByDate('12.18') && flat(fiveRowByDate('12.18').textContent) });
    check('five-day view marks future planned segments', qa('.v2-five-seg.is-plan').length === 2, qa('.v2-five-seg.is-plan').length);
    check('frame starts at 12.16 00:00 (2880 min into the 5-day strip)', q('#windowFrame').style.left === '40%' && q('#windowFrame').style.width === '20%' && q('#windowFrame').getAttribute('aria-valuenow') === '2880', { left: q('#windowFrame').style.left, width: q('#windowFrame').style.width, now: q('#windowFrame').getAttribute('aria-valuenow') });
    check('window hint shows the window end and future inclusion', text('windowHint') === '窗尾 12.17 00:00 · 含未来时段', text('windowHint'));
    check('selected window total and split at 12.16 natural day', text('stat24') === '04:20' && flat(q('#heroSplit').innerText).includes('真机 02:50') && flat(q('#heroSplit').innerText).includes('模拟机 01:30'));
    check('strip and rows have type-coloured segments', Boolean(q('.v2-strip-seg.real')) && Boolean(q('.v2-strip-seg.sim')) && Boolean(q('.v2-five-seg.real')) && Boolean(q('.v2-five-seg.sim')));

    // Tooltip on a sim segment in the five-row view.
    const simFiveSeg = q('.v2-five-seg.sim');
    over(simFiveSeg);
    await sleep(120);
    const simTipText = flat(q('#chartTip').innerText);
    check('five-row sim tooltip shows type and no-air note', q('#chartTip').classList.contains('is-visible') && simTipText.includes('5-DAY VIEW') && simTipText.includes('模拟机') && simTipText.includes('不计空中') && simTipText.includes('开车') && simTipText.includes('关车'), simTipText);
    out(simFiveSeg);
    await sleep(220);

    // Drag the frame +24h: window 12.17 00:00 → 12.18 00:00, counting the future plan.
    await dragFrameByFraction(0.2);
    check('dragging +24h moves the window to 12.17', text('range24') === '12.17 00:00 → 12.18 00:00' && q('#windowFrame').getAttribute('aria-valuenow') === '4320', { range: text('range24'), now: q('#windowFrame').getAttribute('aria-valuenow') });
    check('future plan is counted in an explicit window', text('stat24') === '02:00' && text('stat24Count') === '1 次飞行 · 空中 01:30' && flat(q('#heroSplit').innerText).includes('真机 02:00') && flat(q('#heroSplit').innerText).includes('模拟机 00:00'), { total: text('stat24'), count: text('stat24Count'), split: flat(q('#heroSplit').innerText) });
    check('window end follows the drag', text('windowHint') === '窗尾 12.18 00:00 · 含未来时段', text('windowHint'));

    // Drag another 24h → max start (12.18 00:00), counting the future sim plan.
    await dragFrameByFraction(0.2);
    check('second drag reaches 12.18 00:00', text('range24') === '12.18 00:00 → 12.19 00:00' && q('#windowFrame').getAttribute('aria-valuenow') === '5760', { range: text('range24'), now: q('#windowFrame').getAttribute('aria-valuenow') });
    check('future sim plan is counted in the explicit window', text('stat24') === '01:30' && flat(q('#heroSplit').innerText).includes('真机 00:00') && flat(q('#heroSplit').innerText).includes('模拟机 01:30'), { total: text('stat24'), split: flat(q('#heroSplit').innerText) });
    await dragFrameByFraction(0.2);
    check('frame cannot move beyond the five-day strip', text('range24') === '12.18 00:00 → 12.19 00:00' && q('#windowFrame').getAttribute('aria-valuenow') === '5760', { range: text('range24'), now: q('#windowFrame').getAttribute('aria-valuenow') });

    // Keyboard controls.
    q('#windowFrame').dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    await sleep(80);
    check('Home moves the frame to the start of the strip', text('range24') === '12.14 00:00 → 12.15 00:00' && text('stat24') === '01:20', { range: text('range24'), total: text('stat24') });
    q('#windowFrame').dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    await sleep(80);
    check('End moves the frame to the last possible 24h window', text('range24') === '12.18 00:00 → 12.19 00:00' && q('#windowFrame').getAttribute('aria-valuenow') === '5760', { range: text('range24'), now: q('#windowFrame').getAttribute('aria-valuenow') });
    q('#windowFrame').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    await sleep(80);
    check('ArrowLeft nudges by 1 minute', text('range24') === '12.17 23:59 → 12.18 23:59', text('range24'));

    // Tooltip on a future planned segment in the 12.17 row (after Home? frame only; rows unchanged).
    const planSeg = q('.v2-five-seg.is-plan');
    over(planSeg);
    await sleep(120);
    const planTipText = flat(q('#chartTip').innerText);
    check('future plan tooltip explains the plan and shows full times', q('#chartTip').classList.contains('is-visible') && planTipText.includes('5-DAY VIEW') && planTipText.includes('真机') && planTipText.includes('含未来计划时段') && planTipText.includes(Time.formatClock(f1.start)) && planTipText.includes(Time.formatClock(f1.shutdown)) && planTipText.includes('空中'), planTipText);
    out(planSeg);
    await sleep(220);

    // Back to calendar, month navigation and another day.
    q('#backToCalendar').click();
    await sleep(150);
    check('back-to-calendar restores the calendar and today total', q('#calendarView').hidden === false && q('#fiveView').hidden === true && text('stat24') === '04:20', { total: text('stat24') });
    q('#calPrev').click();
    await sleep(100);
    check('calendar navigates to the previous month', text('calTitle') === '2026 年 11 月' && qa('.v2-cal-cell').length >= 35, text('calTitle'));
    q('#calNext').click();
    await sleep(100);
    check('calendar navigates back to December', text('calTitle') === '2026 年 12 月', text('calTitle'));
    q('#calToday').click();
    await sleep(120);
    check('calendar “回到今天” keeps today selected', text('stat24') === '04:20' && qa('.v2-cal-cell.is-selected').map((c) => c.getAttribute('data-date')).join(',') === '2026-12-16');

    const futureCell = q('.v2-cal-cell[data-date="2026-12-17"]');
    futureCell.click();
    await sleep(160);
    check('selecting a future date opens its five-day view', qa('.v2-five-row.is-selected .five-date b').map((el) => flat(el.textContent)).join(',') === '12.17' && text('stat24') === '02:00', { selected: qa('.v2-five-row.is-selected .five-date b').map((el) => flat(el.textContent)), total: text('stat24') });
    check('future-day view includes planned records and empty future days', fiveRowByDate('12.17') && flat(fiveRowByDate('12.17').querySelector('.five-total b').textContent) === '02:00' && fiveRowByDate('12.18') && flat(fiveRowByDate('12.18').querySelector('.five-total b').textContent) === '01:30' && fiveRowByDate('12.19') && flat(fiveRowByDate('12.19').querySelector('.five-total b').textContent) === '—');
    check('future-day frame starts at 12.17 00:00', q('#windowFrame').style.left === '40%' && q('#windowFrame').getAttribute('aria-valuenow') === '2880', { left: q('#windowFrame').style.left, now: q('#windowFrame').getAttribute('aria-valuenow') });

    q('#dayToday').click();
    await sleep(160);
    check('five-day “今天” returns to today with rows', qa('.v2-five-row.is-selected .five-date b').map((el) => flat(el.textContent)).join(',') === '12.16' && text('stat24') === '04:20' && fiveRowByDate('12.17') !== undefined);
    q('#dayPrev').click();
    await sleep(160);
    check('previous-day button moves the five-day window', qa('.v2-five-row.is-selected .five-date b').map((el) => flat(el.textContent)).join(',') === '12.15' && text('stat24') === '03:05', { selected: qa('.v2-five-row.is-selected .five-date b').map((el) => flat(el.textContent)), total: text('stat24') });
    check('moving to 12.15 keeps two future rows with 12.17 plan', Boolean(fiveRowByDate('12.17')) && flat(fiveRowByDate('12.17').querySelector('.five-total b').textContent) === '02:00');

    // Toggle back to live; future plans vanish from rolling windows.
    q('#modeLive').click();
    await sleep(160);
    check('live toggle restores the rolling 24h view', !q('#anyPanel').hidden === false && q('#livePanel').hidden === false && text('stat24Title') === '最近连续 24 小时' && text('stat24') === '05:50', { title: text('stat24Title'), total: text('stat24') });
    check('live toggle shows updatedAt again', q('#updatedAt').hidden === false && text('updatedAt') === Time.formatClock(T0), { hidden: q('#updatedAt').hidden, updatedAt: text('updatedAt') });
    check('live 168h still excludes future plans', text('stat168') === '12:40', text('stat168'));
    q('#modeAny').click();
    await sleep(160);
    check('re-entering arbitrary mode resets to today’s calendar', q('#calendarView').hidden === false && qa('.v2-cal-cell.is-selected').map((c) => c.getAttribute('data-date')).join(',') === '2026-12-16' && text('stat24') === '04:20');

    // Data changes refresh the arbitrary view without losing the selected date.
    const extra = store.add({ kind: 'sim', start: at(16, 7, 0), shutdown: at(16, 8, 0) });
    await sleep(250);
    check('adding a record refreshes the calendar state', text('stat24') === '05:20', text('stat24'));
    store.remove(extra.id);
    await sleep(250);
    check('removing it restores the calendar total', text('stat24') === '04:20', text('stat24'));

    // With no future plans, the next two days are still rendered as empty rows.
    store.remove(f1.id);
    store.remove(f2.id);
    await sleep(280);
    q('.v2-cal-cell.is-selected').click();
    await sleep(180);
    check('today view keeps both future rows even without records', (() => { const a = fiveRowByDate('12.17'); const b = fiveRowByDate('12.18'); return a && b && a.querySelector('.v2-five-track.is-empty') && b.querySelector('.v2-five-track.is-empty') && a.querySelector('.five-empty-label').textContent.includes('未来') && flat(a.querySelector('.five-total b').textContent) === '—'; })(), qa('.v2-five-row').map((row) => flat(row.textContent)));
  } catch (err) {
    results.push({ name: 'V2 E2E harness completed', pass: false, detail: String((err && err.stack) || err) });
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
