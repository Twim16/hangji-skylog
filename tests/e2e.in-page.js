/*
 * SkyLog in-page E2E check.
 * Run through scripts/capture.mjs --eval-file tests/e2e.in-page.js.
 * It drives the real UI in a headless browser, then returns a pass/fail report.
 */
(async () => {
  const results = [];
  const check = (name, pass, detail) => {
    results.push({ name, pass: Boolean(pass), detail: detail === undefined ? null : detail });
  };
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const q = (selector) => document.querySelector(selector);
  const text = (id) => (document.getElementById(id) || {}).textContent || '';
  const flat = (value) => String(value || '').replace(/\s+/g, ' ').trim();
  const app = window.SkyLog.app;
  const store = app.store;
  const Time = window.SkyLog.Time;
  const Calc = window.SkyLog.Calc;
  const pad = (n) => String(n).padStart(2, '0');
  const dateNow = new Date();
  const currentYear = dateNow.getFullYear();
  const todayISO = () => Time.formatDateISO(Date.now());
  const tomorrowISO = () => Time.formatDateISO(Time.addDays(Date.now(), 1));
  const shown = (id) => text(id).trim();
  const shownMinutes = () => Number(text('stat24Minutes')) || 0;
  const parseHM = (value) => {
    const [h, m] = String(value).trim().split(':').map(Number);
    return h * 60 + m;
  };
  const engineMinutes = (key) => {
    const stats = Calc.computeStats(store.getRecords(), Date.now());
    return stats[key].flightMinutes;
  };
  const invariantText = (label) =>
    check(
      'UI agrees with engine · ' + label,
      shown('stat24') === Time.formatHM(engineMinutes('window24')).text &&
        shown('stat168') === Time.formatHM(engineMinutes('window168')).text &&
        shown('statMonth') === Time.formatHM(engineMinutes('month')).text,
      {
        ui: [shown('stat24'), shown('stat168'), shown('statMonth')],
        engine: [
          engineMinutes('window24'),
          engineMinutes('window168'),
          engineMinutes('month')
        ]
      }
    );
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
  const fillTimes = (values) => {
    Object.keys(values).forEach((key) => setTime(key, values[key]));
  };
  const clearForm = () => {
    const button = document.getElementById('formSecondary');
    if (button) button.click();
  };
  const rowFor = (id) =>
    Array.from(document.querySelectorAll('#recordsList .record')).find(
      (row) => row.getAttribute('data-id') === id
    );
  const waitFor = async (predicate, timeout = 1600) => {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      if (predicate()) return true;
      await sleep(50);
    }
    return false;
  };

  // Freeze "now" to a stable local 16:00 so fixtures that use 09:12–11:54 are
  // always in the past, regardless of when the test runs. Later checks advance
  // this frozen clock minute by minute to verify the rolling windows.
  const realDateNow = Date.now;
  const frozenNow = new Date(realDateNow());
  frozenNow.setHours(16, 0, 0, 0);
  const T0 = frozenNow.getTime();
  Date.now = () => T0;

  try {
    window.SkyLog.app.refresh();
    await sleep(120);

    // ------------------------------------------------------------------
    // 1. Fresh live mode + empty state
    // ------------------------------------------------------------------
    store.clear();
    clearForm();
    await sleep(350);

    check('live mode', document.documentElement.getAttribute('data-mode') === 'live');
    check('localStorage is persistent', store.getStatus().persistent === true);
    check('store starts empty', store.getRecords().length === 0);
    check('empty state visible', !q('#recordsEmpty').hidden && q('#recordsList').hidden);
    check('empty state has demo link', !q('#emptyDemoLink').hidden);
    check('initial totals are zero', text('stat24') === '00:00' && text('stat168') === '00:00' && text('statMonth') === '00:00');
    check('timeline explains empty window', flat(q('#timeline24').innerText).includes('暂无飞行记录'));
    check('form starts empty', q('#startTime').value === '' && q('#airTime').textContent === '--:--');
    check('no error initially', q('#formError').hidden === true);

    // ------------------------------------------------------------------
    // 2. Input normalization helpers
    // ------------------------------------------------------------------
    setTime('start', '930');
    q('#startTime').dispatchEvent(new Event('blur'));
    check('time normalizes on blur', q('#startTime').value === '09:30', q('#startTime').value);

    setDate('start', '12-16');
    q('#startDate').dispatchEvent(new Event('blur'));
    check('date normalizes on blur', q('#startDate').value === currentYear + '-12-16', q('#startDate').value);

    const nativeDate = q('#startPicker');
    const pickerValue = currentYear + '-' + pad(dateNow.getMonth() + 1) + '-10';
    nativeDate.value = pickerValue;
    nativeDate.dispatchEvent(new Event('change', { bubbles: true }));
    check('native date picker change fills date', q('#startDate').value === pickerValue, q('#startDate').value);

    clearForm();
    await sleep(80);
    check('clear resets the form', q('#startTime').value === '' && q('#startDate').value === '', q('#startTime').value);

    // ------------------------------------------------------------------
    // 3. Entry with times only: dates default to today; totals update
    // ------------------------------------------------------------------
    fillTimes({ start: '09:12', takeoff: '09:24', landing: '11:39', shutdown: '11:54' });
    await sleep(80);
    check('live air duration', text('airTime') === '02:15', text('airTime'));
    check('live flight duration', text('flightTime') === '02:42', text('flightTime'));
    check('no roll note for a same-day flight', q('#rollNote').hidden === true);
    check('no error before save', q('#formError').hidden === true);

    q('#saveBtn').click();
    await sleep(280);

    check('one record saved', store.getRecords().length === 1, store.getRecords().length);
    const firstRecord = store.getRecords()[0];
    check(
      'dates defaulted to today',
      Time.formatDateISO(firstRecord.start) === todayISO() && Time.formatDateISO(firstRecord.shutdown) === todayISO(),
      { start: Time.formatDateISO(firstRecord.start), shutdown: Time.formatDateISO(firstRecord.shutdown), today: todayISO() }
    );
    check(
      'saved durations match inputs',
      Calc.durationsOf(firstRecord).airMinutes === 135 && Calc.durationsOf(firstRecord).flightMinutes === 162,
      Calc.durationsOf(firstRecord)
    );
    check('form clears after save', q('#startTime').value === '' && q('#airTime').textContent === '--:--');
    check('records count updates', text('recordsCount').trim() === '1 条', text('recordsCount'));
    check('toast confirms save', flat(q('#toastRegion').innerText).includes('已保存'), flat(q('#toastRegion').innerText));
    check('record row rendered', Boolean(q('#recordsList .record')));
    check(
      'record row shows all four times',
      ['09:12', '09:24', '11:39', '11:54'].every((time) => flat(q('#recordsList .chain').innerText).includes(time)),
      flat(q('#recordsList .chain').innerText)
    );
    check(
      'saved record was written to localStorage',
      JSON.parse(localStorage.getItem('skylog.data.v1') || '{}').records.length === 1
    );
    check('totals include the saved flight', shownMinutes() === 162, shownMinutes());
    invariantText('after first save');

    // ------------------------------------------------------------------
    // 4. Validation: missing field and explicit ordering error
    // ------------------------------------------------------------------
    setTime('start', '09:12');
    q('#saveBtn').click();
    await sleep(120);
    check(
      'missing field shows a clear error',
      !q('#formError').hidden && q('#formError').textContent.includes('请填写关车时间'),
      q('#formError').textContent
    );
    check('invalid row is marked', q('.event-row[data-event="shutdown"]').classList.contains('has-error'));
    check('aria-invalid is applied', q('#shutdownTime').getAttribute('aria-invalid') === 'true');
    check('invalid form does not add a record', store.getRecords().length === 1);
    check(
      'focus moves to the invalid field',
      document.activeElement === q('#shutdownTime'),
      document.activeElement && document.activeElement.id
    );

    const today = todayISO();
    fillTimes({ start: '14:00', takeoff: '13:50', landing: '14:30', shutdown: '14:40' });
    ['start', 'takeoff', 'landing', 'shutdown'].forEach((key) => setDate(key, today));
    q('#saveBtn').click();
    await sleep(120);
    check(
      'explicit backwards order is rejected',
      q('#formError').textContent.includes('起飞时间不能早于开车时间'),
      q('#formError').textContent
    );
    check('ordering error does not add a record', store.getRecords().length === 1);

    clearForm();
    await sleep(80);
    check('clearing hides the error', q('#formError').hidden === true && q('.event-row.has-error') === null);

    // ------------------------------------------------------------------
    // 5. Blank-date cross-midnight order needs explicit confirmation
    // ------------------------------------------------------------------
    fillTimes({ start: '22:40', takeoff: '23:00', landing: '00:30', shutdown: '00:50' });
    await sleep(100);
    check('rollover computes air time', text('airTime') === '01:30', text('airTime'));
    check('rollover computes flight time', text('flightTime') === '02:10', text('flightTime'));
    check(
      'cross-midnight preview explains that confirmation is needed',
      text('computedNote').includes('保存时可确认按次日顺延'),
      text('computedNote')
    );

    q('#saveBtn').click();
    await sleep(220);
    check(
      'blank-date backwards order is rejected by default',
      !q('#formError').hidden && q('#formError').textContent.includes('落地时间不能早于起飞时间'),
      q('#formError').textContent
    );
    check('cross-midnight rollover prompt appears', q('#rolloverPrompt').hidden === false && q('#rolloverText').textContent.includes('按次日'), q('#rolloverText').textContent);
    check('unconfirmed rollover does not add a record', store.getRecords().length === 1, store.getRecords().length);

    q('#rolloverApply').click();
    await sleep(320);
    check('rollover record saved', store.getRecords().length === 2, store.getRecords().length);
    const rollRecord = store.getRecords().find(
      (record) => Time.formatClock(record.start) === '22:40' && Time.formatDateISO(record.start) === todayISO()
    );
    check(
      'rollover record spans midnight',
      Boolean(rollRecord) &&
        Time.formatDateISO(rollRecord.landing) === tomorrowISO() &&
        Time.formatDateISO(rollRecord.shutdown) === tomorrowISO() &&
        Calc.durationsOf(rollRecord).flightMinutes === 130,
      rollRecord
    );
    check('rollover clears the form and prompt', q('#startTime').value === '' && q('#rolloverPrompt').hidden === true && q('#rollNote').hidden === true);
    const rollRow = rowFor(rollRecord.id);
    check('rollover row marks +1 on both next-day times', rollRow && rollRow.querySelectorAll('.day-plus').length === 2);
    invariantText('after rollover save');

    // ------------------------------------------------------------------
    // 6. Editing a record
    // ------------------------------------------------------------------
    const pastRow = rowFor(firstRecord.id);
    pastRow.querySelector('[data-action="edit"]').click();
    await sleep(180);
    check('edit mode UI', q('#new-log').classList.contains('is-editing') && text('formTitleText').trim() === '编辑飞行记录' && !q('#editingTag').hidden && text('saveBtnText').trim() === '保存修改');
    check('edit mode fills times', q('#startTime').value === '09:12' && q('#shutdownTime').value === '11:54' && q('#startDate').value === todayISO(), [q('#startTime').value, q('#shutdownTime').value, q('#startDate').value]);
    check('edit mode recomputes', text('airTime') === '02:15' && text('flightTime') === '02:42');

    setTime('shutdown', '12:04');
    await sleep(100);
    check('edit live recompute', text('flightTime') === '02:52', text('flightTime'));
    q('#saveBtn').click();
    await sleep(280);
    const edited = store.getRecords().find((record) => record.id === firstRecord.id);
    check('edit saved in store', Boolean(edited) && Time.formatClock(edited.shutdown) === '12:04' && Calc.durationsOf(edited).flightMinutes === 172, edited && Calc.durationsOf(edited));
    check('edit does not change record count', store.getRecords().length === 2);
    check('edit mode exits', !q('#new-log').classList.contains('is-editing') && text('formTitleText').trim() === '新增飞行记录' && q('#editingTag').hidden && q('#startTime').value === '');
    check('totals reflect the edit', shownMinutes() === 172, shownMinutes());
    invariantText('after edit');

    // ------------------------------------------------------------------
    // 7. Delete flow: dialog, cancel, confirm
    // ------------------------------------------------------------------
    rowFor(rollRecord.id).querySelector('[data-action="delete"]').click();
    await sleep(120);
    check('delete dialog opens', q('#deleteDialog').open === true);
    check('delete dialog names the record', q('#deleteDialogText').textContent.includes('22:40'), q('#deleteDialogText').textContent);
    q('#deleteCancel').click();
    await sleep(120);
    check('cancel keeps the record', store.getRecords().length === 2 && q('#deleteDialog').open === false);

    rowFor(rollRecord.id).querySelector('[data-action="delete"]').click();
    await sleep(120);
    q('#deleteConfirm').click();
    await sleep(250);
    check('confirm removes only that record', store.getRecords().length === 1 && store.getRecords()[0].id === firstRecord.id, store.getRecords().map((r) => r.id));
    check('delete dialog closes', q('#deleteDialog').open === false);
    check('records UI updates after delete', text('recordsCount').trim() === '1 条');
    check('remaining stat stays correct', shownMinutes() === 172, shownMinutes());
    invariantText('after delete');
    check(
      'deletion is persisted',
      JSON.parse(localStorage.getItem('skylog.data.v1') || '{}').records.length === 1
    );

    // ------------------------------------------------------------------
    // 8. Live rolling window: simulate time passing minute by minute
    // ------------------------------------------------------------------
    await sleep(1250);

    const before24 = shownMinutes();
    const before168 = parseHM(shown('stat168'));
    const simStart = T0 - 25 * 3600000;
    const sim = store.add({
      start: simStart,
      takeoff: simStart + 15 * 60000,
      landing: simStart + 60 * 60000,
      shutdown: T0 - 24 * 3600000 + 10 * 60000
    });
    await sleep(250);
    check('a 25h-old flight contributes its 10-minute overlap', shownMinutes() === before24 + 10, { before24, now: shownMinutes() });
    check('the same flight contributes all 70 minutes to the 168h window', parseHM(shown('stat168')) === before168 + 70, { before168, now: shown('stat168') });
    check('updated-at reflects the window minute', text('updatedAt').trim() === Time.formatClock(T0), text('updatedAt'));
    invariantText('at simulated minute');

    Date.now = () => T0 + 9 * 60000;
    await sleep(1350);
    check('one minute of overlap remains after +9 minutes', shownMinutes() === before24 + 1, { before24, now: shownMinutes() });
    check('window end and updated-at move with the clock', text('updatedAt').trim() === Time.formatClock(T0 + 9 * 60000), text('updatedAt'));

    Date.now = () => T0 + 10 * 60000;
    await sleep(1350);
    check('the flight has left the 24h window after +10 minutes', shownMinutes() === before24, { before24, now: shownMinutes() });
    check('the 168h window still holds the flight', parseHM(shown('stat168')) === before168 + 70, { before168, now: shown('stat168') });
    invariantText('after simulated roll-out');

    Date.now = realDateNow;
    store.remove(sim.id);
    await sleep(1300);
    check('form remains usable after time travel', q('#startTime').value === '');
    invariantText('back at real time');
    check(
      'final persistence state is intact',
      (() => {
        const parsed = JSON.parse(localStorage.getItem('skylog.data.v1') || '{}');
        return parsed.records.length === 1 && Time.formatClock(parsed.records[0].shutdown) === '12:04';
      })()
    );
  } catch (err) {
    results.push({ name: 'E2E harness completed', pass: false, detail: String((err && err.stack) || err) });
  }

  const passed = results.filter((item) => item.pass).length;
  const failed = results.length - passed;
  return {
    summary: { passed, failed, total: results.length },
    failures: results.filter((item) => !item.pass),
    results
  };
})();
