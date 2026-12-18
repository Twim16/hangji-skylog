/*
 * SkyLog · V1.4 E2E checks: overlap/order rules, month-grid detail,
 * today ring, intro/icon copy, and persistence across a fresh page load.
 *
 * Run (live mode, clean profile):
 *   scripts/capture.mjs --url "http://127.0.0.1:4173/index.html" \
 *     --eval-file tests/e2e-v4.in-page.js --profile <tmp-profile>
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
    if (!target) return '';
    if (typeof target === 'string') {
      const el =
        target.startsWith('#') || target.startsWith('.')
          ? q(target)
          : document.getElementById(target) || q(target);
      return el ? el.textContent : '';
    }
    return target.textContent || '';
  };
  const app = window.SkyLog.app;
  const store = app.store;
  const Time = window.SkyLog.Time;
  const Calc = window.SkyLog.Calc;

  const realDateNow = Date.now;
  const T0 = Time.makeLocalDate(2026, 12, 18, 18, 0, 0, 0);
  Date.now = () => T0;

  const at = (day, hour, minute) => Time.makeLocalDate(2026, 12, day, hour, minute, 0, 0);

  const setTime = (key, value) => {
    const el = document.getElementById(key + 'Time');
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const setDate = (key, value) => {
    const el = document.getElementById(key + 'Date');
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const clearForm = () => {
    ['start', 'takeoff', 'landing', 'shutdown'].forEach((key) => {
      setTime(key, '');
      setDate(key, '');
    });
  };
  const save = async (wait) => {
    q('#saveBtn').click();
    await sleep(wait == null ? 260 : wait);
  };
  const rowFor = (id) => q('#recordsList .record[data-id="' + id + '"]');
  const pointerEvent = (type, pointerType) =>
    new PointerEvent(type, {
      bubbles: type !== 'pointerenter' && type !== 'pointerleave',
      cancelable: true,
      pointerType: pointerType || 'mouse'
    });
  const hoverIn = (el) => el.dispatchEvent(pointerEvent('pointerenter', 'mouse'));
  const hoverOut = (el) => el.dispatchEvent(pointerEvent('pointerleave', 'mouse'));
  const pressOutside = () => document.body.dispatchEvent(pointerEvent('pointerdown', 'mouse'));

  try {
    await sleep(1250);
    store.clear();
    clearForm();
    q('#tabReal').click();
    await sleep(160);

    // ==================================================================
    // 1. Static copy and icon
    // ==================================================================
    const introHtml = q('.intro-sub').innerHTML;
    const introParts = introHtml.split('<br>');
    check(
      'intro copy is split into two lines at the requested point and drops the semicolon',
      introParts.length === 2 &&
        flat(introParts[0]).endsWith('飞行时间合并算') &&
        flat(introParts[1]).startsWith('实时 24H、任意 24 / 168H') &&
        !flat(q('.intro-sub').textContent).includes('；') &&
        !flat(q('.intro-sub').textContent).endsWith('。'),
      { parts: introParts.map(flat), text: flat(q('.intro-sub').textContent) }
    );
    const realIconPath = q('.type-tab-ico.real path');
    check(
      'real-aircraft tab icon is drawn upright instead of the old upside-down path',
      Boolean(realIconPath) &&
        realIconPath.getAttribute('d').includes('M11 1.9') &&
        !realIconPath.getAttribute('d').includes('M3.2 14.6'),
      realIconPath && realIconPath.getAttribute('d')
    );

    // ==================================================================
    // 2. Chronological order: shutdown before landing / start must be flagged
    // ==================================================================
    setTime('start', '17:00');
    setTime('takeoff', '17:10');
    setTime('landing', '18:00');
    setTime('shutdown', '17:30');
    await sleep(90);
    await save();
    check(
      'shutdown before landing is rejected with a clear order message',
      !q('#formError').hidden &&
        text('formError').includes('关车时间不能早于落地时间') &&
        text('formError').includes('超过 24 小时') &&
        q('#rolloverPrompt').hidden === true,
      { error: text('formError'), prompt: q('#rolloverPrompt').hidden }
    );
    check('blocked order does not save a record', store.getRecords().length === 0, store.getRecords().length);

    // A 23h overnight entry is offered only after explicit confirmation.
    setTime('takeoff', '');
    setTime('landing', '');
    setTime('shutdown', '16:00');
    await sleep(90);
    await save();
    check(
      'shutdown before start is flagged and offers a next-day confirmation',
      !q('#formError').hidden &&
        text('formError').includes('关车时间不能早于开车时间') &&
        q('#rolloverPrompt').hidden === false &&
        text('rolloverText').includes('按次日') &&
        text('rolloverText').includes('23:00'),
      { error: text('formError'), promptText: text('rolloverText') }
    );
    check('the rollover confirmation is not saved before clicking', store.getRecords().length === 0, store.getRecords().length);
    q('#rolloverApply').click();
    await sleep(340);
    const rolled = store.getRecords()[0];
    check(
      'confirming the rollover saves one next-day record',
      store.getRecords().length === 1 &&
        Boolean(rolled) &&
        Time.formatDateISO(rolled.start) === '2026-12-18' &&
        Time.formatDateISO(rolled.shutdown) === '2026-12-19' &&
        Calc.durationsOf(rolled).flightMinutes === 1380 &&
        q('#formError').hidden === true &&
        q('#rolloverPrompt').hidden === true,
      rolled
    );

    // ==================================================================
    // 3. Time overlap: real and sim cannot overlap; touching edges can
    // ==================================================================
    store.clear();
    clearForm();
    await sleep(120);
    const realA = store.add({ kind: 'real', start: at(18, 17, 0), shutdown: at(18, 19, 0) });
    const simB = store.add({ kind: 'sim', start: at(18, 21, 0), shutdown: at(18, 22, 0) });
    app.refresh();
    await sleep(160);

    q('#tabSim').click();
    setTime('start', '17:30');
    setTime('shutdown', '18:30');
    await sleep(100);
    check(
      'an overlapping sim entry is warned about while typing',
      !q('#formError').hidden && text('formError').includes('时间重叠') && text('formError').includes('真机') && text('formError').includes('17:00') && text('formError').includes('19:00'),
      text('formError')
    );
    await save();
    check('overlapping sim entry is blocked', store.getRecords().length === 2, store.getRecords().length);
    check(
      'overlap marks both time fields and focuses start',
      q('.event-row[data-event="start"]').classList.contains('has-error') &&
        q('.event-row[data-event="shutdown"]').classList.contains('has-error') &&
        document.activeElement === q('#startTime'),
      document.activeElement && document.activeElement.id
    );

    q('#tabReal').click();
    setTime('start', '20:30');
    setTime('shutdown', '21:30');
    await sleep(90);
    await save();
    check(
      'overlapping real entry against a sim record is blocked too',
      store.getRecords().length === 2 &&
        text('formError').includes('时间重叠') &&
        text('formError').includes('模拟机') &&
        text('formError').includes('21:00'),
      text('formError')
    );

    setTime('start', '19:00');
    setTime('shutdown', '20:00');
    await sleep(90);
    await save();
    const touching = store.getRecords().find((record) => Time.formatClock(record.start) === '19:00');
    check(
      'entries that only touch at 19:00 are allowed',
      store.getRecords().length === 3 && Boolean(touching) && q('#formError').hidden === true,
      { count: store.getRecords().length, error: text('formError') }
    );

    // Editing a record ignores itself...
    rowFor(realA.id).querySelector('[data-action="edit"]').click();
    await sleep(180);
    setTime('start', '17:30');
    await save();
    const editedA = store.getRecords().find((record) => record.id === realA.id);
    check(
      'editing a record does not conflict with its own old interval',
      store.getRecords().length === 3 && Boolean(editedA) && Time.formatClock(editedA.start) === '17:30' && q('#formError').hidden === true,
      editedA
    );

    // ...but editing it into another record's interval is still blocked.
    const touchingId = touching.id;
    rowFor(touchingId).querySelector('[data-action="edit"]').click();
    await sleep(180);
    setTime('shutdown', '21:30');
    await save();
    const stillTouching = store.getRecords().find((record) => record.id === touchingId);
    check(
      'editing a record into another record is blocked',
      store.getRecords().length === 3 &&
        Boolean(stillTouching) &&
        Time.formatClock(stillTouching.shutdown) === '20:00' &&
        text('formError').includes('时间重叠') &&
        text('formError').includes('模拟机'),
      { error: text('formError'), record: stillTouching }
    );
    q('#formSecondary').click();
    await sleep(160);

    // ==================================================================
    // 4. Month card: today ring + expandable month grid
    // ==================================================================
    store.clear();
    clearForm();
    await sleep(140);
    const mTodayReal = store.add({ kind: 'real', start: at(18, 9, 0), shutdown: at(18, 10, 0) });
    const mTodaySim = store.add({ kind: 'sim', start: at(18, 11, 0), shutdown: at(18, 12, 0) });
    const mBothReal = store.add({ kind: 'real', start: at(17, 10, 0), shutdown: at(17, 11, 0) });
    const mBothSim = store.add({ kind: 'sim', start: at(17, 12, 0), shutdown: at(17, 13, 0) });
    const mReal = store.add({ kind: 'real', start: at(16, 9, 0), shutdown: at(16, 10, 0) });
    const mSim = store.add({ kind: 'sim', start: at(15, 9, 0), shutdown: at(15, 10, 0) });
    const mFuture = store.add({ kind: 'real', start: at(20, 10, 0), shutdown: at(20, 11, 0) });
    app.refresh();
    await sleep(220);

    const todayStrip = q('#monthStrip .month-cell.is-today');
    check(
      'month strip keeps the today ring above coloured flight segments',
      Boolean(todayStrip) &&
        qa('#monthStrip .month-cell.is-today .m-seg').length === 2 &&
        getComputedStyle(todayStrip, '::after').boxShadow !== 'none',
      {
        segs: qa('#monthStrip .month-cell.is-today .m-seg').length,
        ring: todayStrip && getComputedStyle(todayStrip, '::after').boxShadow
      }
    );
    check(
      'month card exposes a collapse/expand control and hidden detail by default',
      q('#monthToggle').getAttribute('aria-expanded') === 'false' &&
        q('#monthDetail').getAttribute('aria-hidden') === 'true' &&
        q('#monthDetail').hidden === false &&
        getComputedStyle(q('#monthDetail')).visibility === 'hidden',
      { expanded: q('#monthToggle').getAttribute('aria-expanded'), visibility: getComputedStyle(q('#monthDetail')).visibility }
    );

    hoverIn(q('#monthCard'));
    await sleep(260);
    check(
      'hovering the month card expands the month-grid detail',
      q('#monthCard').classList.contains('is-open') &&
        q('#monthToggle').getAttribute('aria-expanded') === 'true' &&
        q('#monthDetail').getAttribute('aria-hidden') === 'false' &&
        getComputedStyle(q('#monthDetail')).visibility === 'visible',
      { open: q('#monthCard').classList.contains('is-open'), aria: q('#monthToggle').getAttribute('aria-expanded') }
    );
    await sleep(280);

    const monthCells = qa('#monthDetailGrid .month-cal-cell');
    const dayCells = qa('#monthDetailGrid .month-cal-cell:not(.is-out)');
    const todayCell = q('#monthDetailGrid .month-cal-cell.is-today');
    const bothCell = qa('#monthDetailGrid .month-cal-cell.is-mixed');
    const futureCell = qa('#monthDetailGrid .month-cal-cell.is-future').find((cell) => flat(cell.textContent) === '20');
    check(
      'month grid has weekday headers and every day of the month numbered 1–31',
      qa('#monthDetailGrid .month-cal-weekdays span').length === 7 &&
        dayCells.length === 31 &&
        flat(dayCells[0].textContent) === '1' &&
        flat(dayCells[30].textContent) === '31',
      { weekdays: qa('#monthDetailGrid .month-cal-weekdays span').length, days: dayCells.length }
    );
    check(
      'month grid colours real, sim and mixed days and marks future days',
      qa('#monthDetailGrid .month-cal-cell.is-real').length === 1 &&
        qa('#monthDetailGrid .month-cal-cell.is-sim').length === 1 &&
        bothCell.length === 2 &&
        Boolean(futureCell) &&
        dayCells.filter((cell) => cell.classList.contains('is-future')).length === 13,
      {
        real: qa('#monthDetailGrid .month-cal-cell.is-real').length,
        sim: qa('#monthDetailGrid .month-cal-cell.is-sim').length,
        mixed: bothCell.length,
        future: dayCells.filter((cell) => cell.classList.contains('is-future')).length
      }
    );
    check(
      'month grid today cell is day 18, has a black inset ring and mixed colours',
      Boolean(todayCell) &&
        flat(todayCell.textContent) === '18' &&
        todayCell.classList.contains('is-mixed') &&
        getComputedStyle(todayCell).boxShadow.includes('inset'),
      { text: todayCell && flat(todayCell.textContent), classes: todayCell && todayCell.className, shadow: todayCell && getComputedStyle(todayCell).boxShadow }
    );
    check(
      'month detail legend, hint and range are populated',
      flat(q('#monthDetailGrid').getAttribute('aria-label')) === '本月逐日飞行日历' &&
        flat(text('#monthDetail')).includes('黑圈标出今天') &&
        /12\.01 00:00 → 12\.18 18:00/.test(text('monthDetailRange')),
      { range: text('monthDetailRange') }
    );

    hoverOut(q('#monthCard'));
    await sleep(120);
    check('leaving the month card closes the hover detail', !q('#monthCard').classList.contains('is-open'), q('#monthCard').className);

    q('#monthToggle').click();
    await sleep(220);
    check('clicking the month tag pins the month detail open', q('#monthCard').classList.contains('is-open') && q('#monthToggle').getAttribute('aria-expanded') === 'true');
    pressOutside();
    await sleep(140);
    check('clicking outside closes the pinned month detail', !q('#monthCard').classList.contains('is-open'));

    q('#monthToggle').click();
    await sleep(180);
    q('#monthCard').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    await sleep(140);
    check('Escape closes the month detail', !q('#monthCard').classList.contains('is-open'));

    // ==================================================================
    // 5. Records persist across a fresh page load
    // ==================================================================
    clearForm();
    q('#tabReal').click();
    setTime('start', '07:00');
    setTime('shutdown', '08:00');
    await sleep(80);
    await save();
    const persistedRecord = store.getRecords().find((record) => Time.formatClock(record.start) === '07:00');
    check(
      'a record added through the form is written to localStorage',
      Boolean(persistedRecord) && store.getRecords().length === 8 && localStorage.getItem('skylog.data.v1').includes(persistedRecord.id),
      { count: store.getRecords().length, record: persistedRecord }
    );

    const frame = document.createElement('iframe');
    frame.id = 'reloadFrame';
    frame.setAttribute('aria-hidden', 'true');
    frame.style.position = 'fixed';
    frame.style.left = '-10000px';
    frame.style.top = '0';
    frame.style.width = '1200px';
    frame.style.height = '900px';
    frame.src = location.origin + location.pathname;
    const loaded = new Promise((resolve) => {
      frame.addEventListener('load', () => resolve(true), { once: true });
      setTimeout(() => resolve(false), 8000);
    });
    document.body.appendChild(frame);
    const didLoad = await loaded;
    let frameRecords = [];
    let frameRow = null;
    let frameCount = '';
    if (didLoad) {
      for (let i = 0; i < 30; i++) {
        await sleep(120);
        const win = frame.contentWindow;
        if (win && win.SkyLog && win.SkyLog.app && win.SkyLog.app.store.getRecords().length) break;
      }
      const win = frame.contentWindow;
      if (win && win.SkyLog && win.SkyLog.app) {
        frameRecords = win.SkyLog.app.store.getRecords();
        frameRow = win.document.querySelector('#recordsList .record[data-id="' + persistedRecord.id + '"]');
        frameCount = win.document.querySelector('#recordsCount').textContent;
      }
    }
    check(
      'a fresh page load reads the saved record back from localStorage',
      didLoad &&
        frameRecords.some((record) => record.id === persistedRecord.id) &&
        frameRecords.length === 8 &&
        Boolean(frameRow) &&
        flat(frameCount) === '8 条',
      { didLoad, frameCount: frameRecords.length, row: Boolean(frameRow), count: frameCount }
    );
    if (frame.parentNode) frame.parentNode.removeChild(frame);

    // No overlap helper sanity check against the fixture set.
    const overlapProbe = Calc.findOverlap(store.getRecords(), at(18, 9, 30), at(18, 10, 30));
    check('overlap helper finds the saved morning fixture', overlapProbe && (overlapProbe.id === mTodayReal.id || overlapProbe.id === mTodaySim.id), overlapProbe && overlapProbe.id);
  } catch (err) {
    results.push({ name: 'unexpected script error', pass: false, detail: String((err && err.stack) || err) });
  } finally {
    Date.now = realDateNow;
  }

  return JSON.stringify(results, null, 2);
})()
