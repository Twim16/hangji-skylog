/*
 * SkyLog V6 E2E: unified promoted interval strips.
 *
 * Covers:
 *  - live 24H hero promotes its 统计区间 strip (same style as arbitrary windows)
 *  - week card and week detail both show a matching highlighted 统计区间 bar
 *  - month card and month detail both show a matching highlighted 统计区间 bar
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

  try {
    await sleep(900);

    // ---- 1. Live 24H hero ----
    const heroRange = q('.hero-range');
    check(
      'live 24H hero promotes 统计区间 as an emphasized strip',
      isPromotedHero('统计区间') && text('heroRangeLabel') === '统计区间' && text('range24').includes('→'),
      { cls: heroRange && heroRange.className, label: text('heroRangeLabel'), range: text('range24') }
    );
    check(
      'live 24H keeps its 更新于 readout beside the promoted interval',
      text('heroUpdatedLabel') === '更新于' && Boolean(q('#updatedAt')) && q('.hero-updated').getClientRects().length > 0,
      { updatedLabel: text('heroUpdatedLabel') }
    );

    // ---- 2. Week card summary ----
    const weekStrip = q('#weekCard .stat-foot.interval-strip');
    const weekLabel = weekStrip && weekStrip.querySelector('.range-label');
    const weekValue = weekStrip && weekStrip.querySelector('#range168');
    check(
      'week card exposes a highlighted 统计区间 strip with a bold range',
      Boolean(weekStrip) && text(weekLabel) === '统计区间' && isBoldValue(weekValue) && text('range168').includes('→') && Boolean(weekStrip.querySelector('.week-foot-hint')),
      { label: text(weekLabel), range: text('range168'), size: weekValue && styleOf(weekValue).fontSize, weight: weekValue && styleOf(weekValue).fontWeight }
    );

    // ---- 3. Week detail ----
    const weekDetailStrip = q('#weekDetail .week-detail-interval.interval-strip');
    check(
      'week detail repeats the same interval bar with a sync note',
      Boolean(weekDetailStrip) &&
        text(weekDetailStrip.querySelector('.range-label')) === '统计区间' &&
        text(weekDetailStrip.querySelector('#weekDetailRange')) === text('range168') &&
        text(weekDetailStrip.querySelector('.interval-note')) === '与上方卡片同区间' &&
        isBoldValue(weekDetailStrip.querySelector('#weekDetailRange')),
      { label: weekDetailStrip && text(weekDetailStrip.querySelector('.range-label')), range: text('weekDetailRange'), note: weekDetailStrip && text(weekDetailStrip.querySelector('.interval-note')) }
    );
    q('#weekToggle').click();
    await sleep(420);
    check(
      'opening week detail reveals the highlighted interval inside the detail panel',
      q('#weekCard').classList.contains('is-open') &&
        styleOf(q('#weekDetail')).visibility === 'visible' &&
        weekDetailStrip.getClientRects().length > 0,
      { open: q('#weekCard').classList.contains('is-open'), visibility: styleOf(q('#weekDetail')).visibility }
    );
    q('#weekToggle').click();
    await sleep(260);

    // ---- 4. Month card ----
    const monthStrip = q('#monthCard .stat-foot.interval-strip');
    const monthLabel = monthStrip && monthStrip.querySelector('.range-label');
    const monthValue = monthStrip && monthStrip.querySelector('#rangeMonth');
    check(
      'month card exposes a highlighted 统计区间 strip with a bold range',
      Boolean(monthStrip) && text(monthLabel) === '统计区间' && isBoldValue(monthValue) && text('rangeMonth').includes('→') && Boolean(monthStrip.querySelector('.foot-right')),
      { label: text(monthLabel), range: text('rangeMonth'), size: monthValue && styleOf(monthValue).fontSize, weight: monthValue && styleOf(monthValue).fontWeight }
    );

    // ---- 5. Month detail ----
    const monthDetailStrip = q('#monthDetail .week-detail-interval.interval-strip');
    check(
      'month detail repeats the same interval bar with a sync note',
      Boolean(monthDetailStrip) &&
        text(monthDetailStrip.querySelector('.range-label')) === '统计区间' &&
        text(monthDetailStrip.querySelector('#monthDetailRange')) === text('rangeMonth') &&
        text(monthDetailStrip.querySelector('.interval-note')) === '与上方卡片同区间' &&
        isBoldValue(monthDetailStrip.querySelector('#monthDetailRange')),
      { label: monthDetailStrip && text(monthDetailStrip.querySelector('.range-label')), range: text('monthDetailRange'), note: monthDetailStrip && text(monthDetailStrip.querySelector('.interval-note')) }
    );
    q('#monthToggle').click();
    await sleep(420);
    check(
      'opening month detail reveals the highlighted interval inside the detail panel',
      q('#monthCard').classList.contains('is-open') &&
        styleOf(q('#monthDetail')).visibility === 'visible' &&
        monthDetailStrip.getClientRects().length > 0,
      { open: q('#monthCard').classList.contains('is-open'), visibility: styleOf(q('#monthDetail')).visibility }
    );
    q('#monthToggle').click();
    await sleep(260);

    // ---- 6. Arbitrary modes keep the same promoted range visual ----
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
      { cls: q('.hero-range').className, label: text('heroRangeLabel'), range: text('range24'), fiveHidden: q('#fiveView').hidden }
    );

    // Both detail toggles must leave the interval strips visible on the card
    // even while the detail overlay is closed.
    check(
      'week and month interval strips remain visible after closing details',
      !q('#weekCard').classList.contains('is-open') &&
        !q('#monthCard').classList.contains('is-open') &&
        weekStrip.getClientRects().length > 0 &&
        monthStrip.getClientRects().length > 0,
      { weekOpen: q('#weekCard').classList.contains('is-open'), monthOpen: q('#monthCard').classList.contains('is-open') }
    );
  } catch (err) {
    results.push({ name: 'unexpected script error', pass: false, detail: String((err && err.stack) || err) });
  }

  return JSON.stringify(results, null, 2);
})()
