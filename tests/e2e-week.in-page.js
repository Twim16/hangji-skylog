/*
 * SkyLog · 7 × 24h hover-detail E2E checks (demo data, run in-page).
 *
 * Run:
 *   scripts/capture.mjs --url "http://127.0.0.1:4173/index.html?demo=1" \
 *     --eval-file tests/e2e-week.in-page.js --profile <tmp-profile>
 *
 * Hover is driven with real PointerEvents so the same handlers as a mouse are
 * exercised. Time is frozen to the current minute so a background minute tick
 * cannot rebuild the rows mid-assertion; a final block adds a flight that
 * crosses a 24h bucket boundary to test clipped tooltips.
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
  const text = (el) => (el ? el.textContent : '');
  const app = window.SkyLog.app;
  const store = app.store;
  const Time = window.SkyLog.Time;
  const Calc = window.SkyLog.Calc;

  const weekCard = q('#weekCard');
  const toggle = q('#weekToggle');
  const detail = q('#weekDetail');
  const rows = q('#weekRows');
  const tip = q('#chartTip');

  const pointerEvent = (type, pointerType) =>
    new PointerEvent(type, { bubbles: type !== 'pointerenter' && type !== 'pointerleave', cancelable: true, pointerType: pointerType || 'mouse' });
  const hoverIn = (el, type) => el.dispatchEvent(pointerEvent('pointerenter', type));
  const hoverOut = (el, type) => el.dispatchEvent(pointerEvent('pointerleave', type));
  const over = (el) => el.dispatchEvent(pointerEvent('pointerover', 'mouse'));
  const out = (el) => el.dispatchEvent(pointerEvent('pointerout', 'mouse'));
  const pressOutside = () => document.body.dispatchEvent(pointerEvent('pointerdown', 'mouse'));
  const waitOpen = async (shouldOpen) => {
    for (let i = 0; i < 20; i++) {
      await sleep(40);
      if (weekCard.classList.contains('is-open') === shouldOpen) return true;
    }
    return false;
  };
  const weekRows = () => Array.from(rows.querySelectorAll('.week-row'));

  const realDateNow = Date.now;
  const T0 = Math.floor(realDateNow() / 60000) * 60000;
  Date.now = () => T0;

  try {
    await sleep(1250); // let the app settle on the frozen minute
    // This suite covers the continuous rolling 168H view; the card defaults to
    // 7 calendar days now, so switch explicitly.
    q('.week-mode-btn[data-week-mode="rolling"]').click();
    await sleep(280);

    // ------------------------------------------------------------------
    // 1. Structure (collapsed state)
    // ------------------------------------------------------------------
    const stats = Calc.computeStats(store.getRecords(), T0);
    check('demo mode is active', document.documentElement.getAttribute('data-mode') === 'demo');
    check(
      'week card starts collapsed',
      !weekCard.classList.contains('is-open') &&
        toggle.getAttribute('aria-expanded') === 'false' &&
        detail.getAttribute('aria-hidden') === 'true'
    );
    check('detail is visually hidden while collapsed', getComputedStyle(detail).visibility === 'hidden');
    check('there are exactly seven 24h rows', weekRows().length === 7, weekRows().length);
    check(
      'row segment counts match the seven rolling buckets',
      weekRows()
        .map((row) => row.querySelectorAll('.week-seg').length)
        .join(',') ===
        stats.buckets.map((bucket) => bucket.segments.length).join(','),
      {
        dom: weekRows().map((row) => row.querySelectorAll('.week-seg').length),
        engine: stats.buckets.map((bucket) => bucket.segments.length)
      }
    );
    check(
      'every row is labelled as a continuous 24h window',
      weekRows().every((row) => text(row.querySelector('.week-row-dates')).includes('→')) &&
        weekRows().every((row) => flat(text(row.querySelector('.week-row-sub'))) === '连续 24h')
    );
    check(
      'row totals match bucket engine values',
      weekRows().every((row, index) => {
        const bucket = stats.buckets[index];
        const expected = bucket.flightMinutes > 0 ? Time.formatHM(bucket.flightMinutes).text : '—';
        return flat(text(row.querySelector('.week-row-total'))) === expected;
      })
    );
    check(
      'last row total equals the 24h total',
      flat(text(weekRows()[6].querySelector('.week-row-total'))) === Time.formatHM(stats.window24.flightMinutes).text
    );
    check(
      'row tracks are labelled with their exact 24h bounds',
      weekRows().every((row, index) => {
        const label = row.querySelector('.week-row-track').getAttribute('aria-label');
        return (
          label.includes(Time.formatStamp(stats.buckets[index].start, T0)) &&
          label.includes(Time.formatStamp(stats.buckets[index].end, T0))
        );
      })
    );
    const seg24 = qa('.timeline-segment.seg-target');
    check(
      '24h timeline segments are focusable buttons with start/shutdown labels',
      seg24.length === stats.window24.segments.length &&
        seg24.every((seg) => seg.tagName === 'BUTTON' && seg.getAttribute('aria-label').includes('开车') && seg.getAttribute('aria-label').includes('关车')),
      seg24.map((seg) => seg.getAttribute('aria-label'))
    );
    check('week card range matches the 168h window while detail is open', flat(text(q('#range168'))) === Time.formatStamp(stats.window168.start, T0) + ' → ' + Time.formatStamp(T0, T0));

    // ------------------------------------------------------------------
    // 2. Hover expands the module; rows animate in; tooltip works
    // ------------------------------------------------------------------
    hoverIn(weekCard);
    await sleep(60);
    check('hover intent does not snap the card open instantly', !weekCard.classList.contains('is-open'));
    const hoverOpened = await waitOpen(true);
    check('hovering the card expands the week detail', hoverOpened && toggle.getAttribute('aria-expanded') === 'true' && detail.getAttribute('aria-hidden') === 'false');
    check('detail becomes visible', getComputedStyle(detail).visibility === 'visible');
    await sleep(520);
    check(
      'rows are fully revealed after the stagger',
      weekRows().every((row) => Number(getComputedStyle(row).opacity) > 0.98),
      weekRows().map((row) => getComputedStyle(row).opacity)
    );

    const lastSeg = rows.querySelector('.week-row:last-child .week-seg:last-child');
    const lastRecord = store.getRecords().find((record) => record.id === lastSeg.getAttribute('data-flight-id'));
    check('a last-row segment belongs to a real record', Boolean(lastRecord) && lastSeg.getAttribute('data-context') === 'week');
    over(lastSeg);
    await sleep(120);
    check('hovering an orange segment shows the rich tooltip', tip.classList.contains('is-visible') && tip.getAttribute('aria-hidden') === 'false');
    const weekTipText = flat(tip.innerText);
    check(
      'week tooltip shows the flight date and both engine times',
      weekTipText.includes(Time.formatMonthDay(lastRecord.start)) &&
        weekTipText.includes('开车') &&
        weekTipText.includes(Time.formatClock(lastRecord.start)) &&
        weekTipText.includes('关车') &&
        weekTipText.includes(Time.formatClock(lastRecord.shutdown)),
      weekTipText
    );
    check(
      'week tooltip shows flight and air durations',
      weekTipText.includes('飞行 ' + Time.formatHM(Calc.durationsOf(lastRecord).flightMinutes).text) &&
        weekTipText.includes('空中 ' + Time.formatHM(Calc.durationsOf(lastRecord).airMinutes).text),
      weekTipText
    );
    check('week tooltip is tagged as the 7 × 24h detail', weekTipText.includes('7 × 24H'));
    check(
      'tooltip stays inside the viewport',
      (() => {
        const r = tip.getBoundingClientRect();
        return r.left >= 0 && r.right <= window.innerWidth + 0.5 && r.top >= 0 && r.bottom <= window.innerHeight + 0.5;
      })(),
      (() => { const r = tip.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, w: innerWidth, h: innerHeight }; })()
    );

    out(lastSeg);
    await sleep(240);
    check('tooltip hides after leaving the segment', !tip.classList.contains('is-visible'));
    check('detail stays open while the pointer remains on the card', weekCard.classList.contains('is-open'));

    hoverOut(weekCard);
    const hoverClosed = await waitOpen(false);
    await sleep(260);
    check('leaving the card collapses the detail', hoverClosed && detail.getAttribute('aria-hidden') === 'true' && toggle.getAttribute('aria-expanded') === 'false');
    check('leaving the card also hides the tooltip', !tip.classList.contains('is-visible'));

    // ------------------------------------------------------------------
    // 3. 24h timeline uses the same tooltip language
    // ------------------------------------------------------------------
    const first24 = seg24[0];
    const first24Record = store.getRecords().find((record) => record.id === first24.getAttribute('data-flight-id'));
    over(first24);
    await sleep(120);
    const tip24Text = flat(tip.innerText);
    check('24h tooltip appears on an orange timeline segment', tip.classList.contains('is-visible'));
    check(
      '24h tooltip shows start/shutdown and is tagged 24H WINDOW',
      tip24Text.includes('24H WINDOW') &&
        tip24Text.includes(Time.formatClock(first24Record.start)) &&
        tip24Text.includes(Time.formatClock(first24Record.shutdown)) &&
        tip24Text.includes('开车') &&
        tip24Text.includes('关车'),
      tip24Text
    );
    out(first24);
    await sleep(240);
    check('24h tooltip hides after leaving the segment', !tip.classList.contains('is-visible'));

    // ------------------------------------------------------------------
    // 4. Click / pin / outside close
    // ------------------------------------------------------------------
    toggle.click();
    await waitOpen(true);
    await sleep(320);
    check('clicking the toggle opens and pins the detail', weekCard.classList.contains('is-open') && toggle.getAttribute('aria-expanded') === 'true');
    hoverIn(weekCard);
    await sleep(220);
    hoverOut(weekCard);
    await sleep(260);
    check('pinned detail stays open after the pointer leaves', weekCard.classList.contains('is-open'));
    pressOutside();
    await sleep(300);
    check('pointerdown outside closes a pinned detail', !weekCard.classList.contains('is-open') && toggle.getAttribute('aria-expanded') === 'false');
    check('outside press also hides any pinned tooltip', !tip.classList.contains('is-visible'), tip.className);

    toggle.click();
    await waitOpen(true);
    await sleep(300);
    toggle.click();
    await sleep(320);
    check('toggle click again closes the detail', !weekCard.classList.contains('is-open') && toggle.getAttribute('aria-expanded') === 'false');

    // ------------------------------------------------------------------
    // 5. Clipping at a 24h bucket boundary
    // ------------------------------------------------------------------
    const boundary = T0 - 144 * 3600000; // end of bucket 0 / start of bucket 1
    const crossStart = boundary - 30 * 60000;
    const cross = store.add({
      start: crossStart,
      takeoff: crossStart + 10 * 60000,
      landing: boundary + 10 * 60000,
      shutdown: boundary + 30 * 60000
    });
    await sleep(350);
    const updatedStats = Calc.computeStats(store.getRecords(), T0);
    const updatedRows = weekRows();
    const crossSeg0 = updatedRows[0].querySelector('.week-seg[data-flight-id="' + cross.id + '"]');
    const crossSeg1 = updatedRows[1].querySelector('.week-seg[data-flight-id="' + cross.id + '"]');
    check(
      'a boundary-crossing flight is split into both rows',
      Boolean(crossSeg0) && Boolean(crossSeg1),
      {
        row0: updatedRows[0].querySelectorAll('.week-seg').length,
        row1: updatedRows[1].querySelectorAll('.week-seg').length,
        crossInRow0: Boolean(crossSeg0),
        crossInRow1: Boolean(crossSeg1)
      }
    );
    check(
      'both rows show only their 30-minute overlap',
      flat(text(updatedRows[0].querySelector('.week-row-total'))) === Time.formatHM(updatedStats.buckets[0].flightMinutes).text &&
        flat(text(updatedRows[1].querySelector('.week-row-total'))) === Time.formatHM(updatedStats.buckets[1].flightMinutes).text,
      [updatedStats.buckets[0].flightMinutes, updatedStats.buckets[1].flightMinutes]
    );

    hoverIn(weekCard);
    await waitOpen(true);
    await sleep(420);
    const crossSeg = rows.querySelector('.week-row[data-bucket="0"] .week-seg[data-flight-id="' + cross.id + '"]');
    over(crossSeg);
    await sleep(120);
    const crossTip = flat(tip.innerText);
    check(
      'clipped segment tooltip still shows the full start and shutdown times',
      crossTip.includes(Time.formatClock(cross.start)) && crossTip.includes(Time.formatClock(cross.shutdown)),
      crossTip
    );
    check('clipped segment tooltip explains the row overlap', crossTip.includes('本行显示'), crossTip);
    out(crossSeg);
    await sleep(220);
    hoverOut(weekCard);
    await waitOpen(false);
    await sleep(200);

    check(
      'the 24h and 168h totals still agree with the engine after the new flight',
      text(q('#stat24')).trim() === Time.formatHM(updatedStats.window24.flightMinutes).text &&
        text(q('#stat168')).trim() === Time.formatHM(updatedStats.window168.flightMinutes).text
    );
  } catch (err) {
    results.push({ name: 'Week E2E harness completed', pass: false, detail: String((err && err.stack) || err) });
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
