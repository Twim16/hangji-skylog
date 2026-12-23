/*
 * SkyLog V6 E2E: unified promoted interval strips (single source of truth).
 *
 * Covers:
 *  - live 24H hero promotes its 统计区间 strip (same style as arbitrary windows)
 *  - week / month cards each show exactly one highlighted 统计区间 strip
 *  - expanding week / month details does NOT duplicate the interval strip;
 *    the card strip remains the one interval readout
 *  - arbitrary 24H calendar / five-day modes keep the same emphasized range style
 *
 * Run through scripts/capture.mjs --eval-file tests/e2e-v6.in-page.js
 * (use ?demo=1 for populated week/month cards).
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
  const styleOf = (el) => (el ? getComputedStyle(el) : null);
  const isBoldValue = (el) => {
    const s = styleOf(el);
    return Boolean(s) && parseFloat(s.fontSize) >= 11 && Number(s.fontWeight) >= 600;
  };
  const isPromotedHero = (label) => {
    const range = q('.hero-range');
    const lab = q('#heroRangeLabel');
    const value = q('#range24');
    const ls = styleOf(lab);
    const vs = styleOf(value);
    return (
      Boolean(range && range.classList.contains('is-window')) &&
      Boolean(lab && value) &&
      text(lab) === label &&
      Boolean(ls) &&
      ls.backgroundColor !== 'rgba(0, 0, 0, 0)' &&
      parseFloat(vs.fontSize) >= 14 &&
      Number(vs.fontWeight) >= 600
    );
  };
  const visibleStripsIn = (root) =>
    qa('.interval-strip')
      .filter((el) => (!root || root.contains(el)) && el.getClientRects().length > 0)
      .map((el) => text(el.querySelector('.range-label')) + ' ' + text(el.querySelector('.stat-range')));

  try {
    await sleep(900);

    // ---- 1. Live 24H hero ----
    check(
      'live 24H hero promotes 统计区间 as an emphasized strip',
      isPromotedHero('统计区间') && text('range24').includes('→'),
      { cls: q('.hero-range') && q('.hero-range').className, label: text('heroRangeLabel'), range: text('range24') }
    );
    check(
      'live 24H keeps its 更新于 readout beside the promoted interval',
      text('heroUpdatedLabel') === '更新于' && Boolean(q('#updatedAt')) && q('.hero-updated').getClientRects().length > 0,
      { updatedLabel: text('heroUpdatedLabel') }
    );

    // ---- 2. Week card: one strip, no duplicate in detail ----
    const weekStrip = q('#weekCard .stat-foot.interval-strip');
    const weekValue = weekStrip && weekStrip.querySelector('#range168');
    check(
      'week card exposes exactly one highlighted 统计区间 strip with a bold range',
      Boolean(weekStrip) &&
        qa('#weekCard .interval-strip').length === 1 &&
        text(weekStrip.querySelector('.range-label')) === '统计区间' &&
        isBoldValue(weekValue) &&
        text('range168').includes('→'),
      { strips: qa('#weekCard .interval-strip').length, label: text(weekStrip && weekStrip.querySelector('.range-label')), range: text('range168') }
    );
    q('#weekToggle').click();
    await sleep(420);
    check(
      'opening week detail does not add a second interval strip',
      q('#weekCard').classList.contains('is-open') &&
        styleOf(q('#weekDetail')).visibility === 'visible' &&
        qa('#weekDetail .interval-strip').length === 0 &&
        qa('#weekCard .interval-strip').length === 1 &&
        weekStrip.getClientRects().length > 0,
      { detailStrips: qa('#weekDetail .interval-strip').length, cardStrips: qa('#weekCard .interval-strip').length, open: q('#weekCard').classList.contains('is-open') }
    );
    q('#weekToggle').click();
    await sleep(260);

    // ---- 3. Month card: one strip, no duplicate in detail ----
    const monthStrip = q('#monthCard .stat-foot.interval-strip');
    const monthValue = monthStrip && monthStrip.querySelector('#rangeMonth');
    check(
      'month card exposes exactly one highlighted 统计区间 strip with a bold range',
      Boolean(monthStrip) &&
        qa('#monthCard .interval-strip').length === 1 &&
        text(monthStrip.querySelector('.range-label')) === '统计区间' &&
        isBoldValue(monthValue) &&
        text('rangeMonth').includes('→'),
      { strips: qa('#monthCard .interval-strip').length, label: text(monthStrip && monthStrip.querySelector('.range-label')), range: text('rangeMonth') }
    );
    q('#monthToggle').click();
    await sleep(420);
    check(
      'opening month detail keeps only the single card interval strip',
      q('#monthCard').classList.contains('is-open') &&
        styleOf(q('#monthDetail')).visibility === 'visible' &&
        qa('#monthDetail .interval-strip').length === 0 &&
        qa('#monthCard .interval-strip').length === 1 &&
        monthStrip.getClientRects().length > 0 &&
        visibleStripsIn(q('#monthCard')).length === 1,
      { detailStrips: qa('#monthDetail .interval-strip').length, cardStrips: qa('#monthCard .interval-strip').length, visible: visibleStripsIn(q('#monthCard')) }
    );
    q('#monthToggle').click();
    await sleep(260);

    // ---- 4. Interval label is unique in the month-calendar view ----
    check(
      'month-grid view has one 统计区间 readout and one calendar legend',
      qa('#monthCard .stat-foot.interval-strip').length === 1 &&
        qa('#monthDetail .month-cal-cell').length >= 28 &&
        qa('#monthDetail .interval-strip').length === 0,
      { calendarCells: qa('#monthDetail .month-cal-cell').length, intervalStrips: qa('#monthDetail .interval-strip').length }
    );

    // ---- 5. Arbitrary modes keep the same promoted range visual ----
    q('#modeAny').click();
    await sleep(380);
    check(
      'arbitrary 24H calendar mode keeps the same emphasized 统计区间 strip',
      isPromotedHero('统计区间') && text('range24').includes('→'),
      { cls: q('.hero-range').className, label: text('heroRangeLabel'), range: text('range24') }
    );

    q('.v2-cal-cell.is-selected').click();
    await sleep(420);
    check(
      'arbitrary 24H five-day mode uses 选框区间 in the same emphasized style',
      q('#fiveView').hidden === false &&
        isPromotedHero('选框区间') &&
        Number(styleOf(q('#range24')).fontWeight) >= 600,
      { cls: q('.hero-range').className, label: text('heroRangeLabel'), range: text('range24') }
    );

    // Both interval strips stay visible on the cards after all detail state.
    check(
      'week and month interval strips remain visible and unique after interactions',
      !q('#weekCard').classList.contains('is-open') &&
        !q('#monthCard').classList.contains('is-open') &&
        weekStrip.getClientRects().length > 0 &&
        monthStrip.getClientRects().length > 0 &&
        qa('#weekCard .interval-strip').length === 1 &&
        qa('#monthCard .interval-strip').length === 1,
      { weekOpen: q('#weekCard').classList.contains('is-open'), monthOpen: q('#monthCard').classList.contains('is-open') }
    );

    // The detail panels should expose no stale detail-range IDs or duplicate labels.
    check(
      'detail panels contain no leftover interval-range elements',
      !q('#weekDetailRange') &&
        !q('#monthDetailRange') &&
        !q('#weekDetail .week-detail-interval') &&
        !q('#monthDetail .week-detail-interval'),
      { weekDetailRange: Boolean(q('#weekDetailRange')), monthDetailRange: Boolean(q('#monthDetailRange')) }
    );
  } catch (err) {
    results.push({ name: 'unexpected script error', pass: false, detail: String((err && err.stack) || err) });
  }

  return JSON.stringify(results, null, 2);
})()
