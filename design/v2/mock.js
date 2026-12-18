/* SkyLog V2 design prototype
 * Static sample data + interaction mockup only. Not the production app.
 * The production site remains unchanged until the design is approved.
 */
(function () {
  'use strict';

  const DAY = 86400000;
  const HOUR = 3600000;
  const MINUTE = 60000;
  const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const NOW = new Date(2026, 11, 16, 16, 55, 0, 0).getTime();
  const TODAY = startOfDay(NOW);

  const ICON_CAL = '<svg viewBox="0 0 18 18" fill="none" aria-hidden="true"><rect x="2.5" y="3.5" width="13" height="12" rx="3" stroke="currentColor" stroke-width="1.2"/><path d="M2.5 7.5H15.5M6 2.2V4.8M12 2.2V4.8" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>';
  const ICON_EDIT = '<svg viewBox="0 0 18 18" fill="none" aria-hidden="true"><path d="M11.7 3.4L14.6 6.3L7.3 13.6L4 14L4.4 10.7L11.7 3.4Z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><path d="M10.2 4.9L13.1 7.8" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>';
  const ICON_TRASH = '<svg viewBox="0 0 18 18" fill="none" aria-hidden="true"><path d="M3.8 5.2H14.2M7.4 5.2V3.9C7.4 3.5 7.7 3.2 8.1 3.2H9.9C10.3 3.2 10.6 3.5 10.6 3.9V5.2M5.4 5.2L5.9 13.9C5.95 14.6 6.5 15.2 7.2 15.2H10.8C11.5 15.2 12.05 14.6 12.1 13.9L12.6 5.2M7.7 8.1V12.3M10.3 8.1V12.3" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const CHECK_ICON = '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M4.5 10.5L8.2 14L15.5 6.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function at(day, hour, minute) {
    return new Date(2026, 11, day, hour, minute, 0, 0).getTime();
  }

  /* A mixed real / simulator sample set. All flights end before NOW. */
  const RECORDS = [
    { id: 'r1', kind: 'real', start: at(16, 13, 47), takeoff: at(16, 14, 2), landing: at(16, 16, 17), shutdown: at(16, 16, 37) },
    { id: 'r2', kind: 'sim', start: at(16, 9, 10), shutdown: at(16, 10, 40) },
    { id: 'r3', kind: 'real', start: at(15, 19, 5), shutdown: at(15, 20, 35) },
    { id: 'r4', kind: 'real', start: at(15, 14, 20), takeoff: at(15, 14, 35), landing: at(15, 15, 30), shutdown: at(15, 15, 55) },
    { id: 'r5', kind: 'sim', start: at(14, 10, 0), shutdown: at(14, 11, 20) },
    { id: 'r6', kind: 'real', start: at(13, 15, 0), takeoff: at(13, 15, 15), landing: at(13, 16, 25), shutdown: at(13, 16, 40) },
    { id: 'r7', kind: 'sim', start: at(12, 18, 0), shutdown: at(12, 19, 0) },
    { id: 'r8', kind: 'real', start: at(11, 8, 0), shutdown: at(11, 9, 15) },
    { id: 'r9', kind: 'real', start: at(9, 17, 30), takeoff: at(9, 17, 45), landing: at(9, 18, 45), shutdown: at(9, 19, 0) },
    { id: 'r10', kind: 'real', start: at(8, 9, 0), shutdown: at(8, 10, 10) },
    { id: 'r11', kind: 'sim', start: at(6, 15, 0), shutdown: at(6, 16, 0) },
    { id: 'r12', kind: 'real', start: at(5, 14, 0), takeoff: at(5, 14, 15), landing: at(5, 15, 15), shutdown: at(5, 15, 30) },
    { id: 'r13', kind: 'sim', start: at(3, 10, 0), shutdown: at(3, 11, 0) },
    { id: 'r14', kind: 'real', start: at(2, 8, 30), shutdown: at(2, 9, 20) },
    { id: 'r15', kind: 'real', start: at(1, 13, 0), takeoff: at(1, 13, 10), landing: at(1, 14, 15), shutdown: at(1, 14, 30) }
  ];

  /* ---------- small utilities ---------- */

  function pad2(n) {
    return (n < 10 ? '0' : '') + n;
  }

  function startOfDay(ts) {
    const d = new Date(ts);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }

  function startOfMonth(ts) {
    const d = new Date(ts);
    d.setDate(1);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }

  function addDays(ts, count) {
    const d = new Date(ts);
    d.setDate(d.getDate() + count);
    return d.getTime();
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function fmtHM(ts) {
    const d = new Date(ts);
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function fmtDate(ts) {
    const d = new Date(ts);
    return pad2(d.getMonth() + 1) + '.' + pad2(d.getDate());
  }

  function fmtDateTime(ts) {
    return fmtDate(ts) + ' ' + fmtHM(ts);
  }

  function weekdayOf(ts) {
    return WEEKDAYS[new Date(ts).getDay()];
  }

  function isoDate(ts) {
    const d = new Date(ts);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function fmtMinutes(totalMinutes) {
    const minutes = Math.max(0, Math.round(totalMinutes));
    return pad2(Math.floor(minutes / 60)) + ':' + pad2(minutes % 60);
  }

  function fmtMs(ms) {
    return fmtMinutes(Math.round(ms / MINUTE));
  }

  function parseTimeText(value) {
    const text = String(value == null ? '' : value).trim().replace(/：/g, ':');
    if (!text) return null;
    const m = /^(\d{1,2})(?::?(\d{1,2}))?$/.exec(text);
    if (!m) return null;
    const h = Number(m[1]);
    const min = m[2] === undefined ? 0 : Number(m[2]);
    if (h > 23 || min > 59) return null;
    return h * 60 + min;
  }

  function parseISODate(value) {
    const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(value || ''));
    if (!m) return null;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    d.setHours(0, 0, 0, 0);
    if (d.getFullYear() !== Number(m[1]) || d.getMonth() !== Number(m[2]) - 1 || d.getDate() !== Number(m[3])) return null;
    return d.getTime();
  }

  function esc(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch];
    });
  }

  /* ---------- time calculations for the mock ---------- */

  function statsForRange(start, end) {
    const stat = { real: 0, sim: 0, air: 0, count: 0, total: 0 };
    RECORDS.forEach(function (record) {
      const overlap = Math.min(record.shutdown, end) - Math.max(record.start, start);
      if (overlap > 0) {
        if (record.kind === 'sim') stat.sim += overlap;
        else stat.real += overlap;
        stat.count += 1;
      }
      if (record.kind === 'real' && record.takeoff != null && record.landing != null) {
        const airOverlap = Math.min(record.landing, end) - Math.max(record.takeoff, start);
        if (airOverlap > 0) stat.air += airOverlap;
      }
    });
    stat.total = stat.real + stat.sim;
    return stat;
  }

  function dayMarks(dayStart) {
    const dayEnd = addDays(dayStart, 1);
    const marks = { real: false, sim: false };
    RECORDS.forEach(function (record) {
      if (Math.min(record.shutdown, dayEnd) > Math.max(record.start, dayStart)) {
        if (record.kind === 'sim') marks.sim = true;
        else marks.real = true;
      }
    });
    return marks;
  }

  function recordIsCompleteReal(record) {
    return record.kind === 'real' && record.takeoff != null && record.landing != null;
  }

  function segmentTitle(record, overlapStart, overlapEnd) {
    const kindLabel = record.kind === 'sim' ? '模拟机' : '真机';
    let detail = '仅开关车 · 未记录空中时间';
    if (record.kind === 'sim') detail = '时长全部计入飞行时间 · 不计空中';
    else if (recordIsCompleteReal(record)) detail = '完整记录 · 含空中时间';
    let title =
      kindLabel +
      ' · ' +
      detail +
      '｜开车 ' +
      fmtHM(record.start) +
      ' → 关车 ' +
      fmtHM(record.shutdown) +
      '｜飞行 ' +
      fmtMs(record.shutdown - record.start);
    if (recordIsCompleteReal(record)) title += ' · 空中 ' + fmtMs(record.landing - record.takeoff);
    if (overlapStart > record.start || overlapEnd < record.shutdown) {
      title += '｜当前窗口显示 ' + fmtHM(overlapStart) + ' → ' + fmtHM(overlapEnd);
    }
    return title;
  }

  function segmentHtml(records, start, end, className, asButton) {
    const span = end - start;
    let html = '';
    records
      .slice()
      .sort(function (a, b) {
        return a.start - b.start;
      })
      .forEach(function (record) {
        const overlapStart = Math.max(record.start, start);
        const overlapEnd = Math.min(record.shutdown, end);
        if (overlapEnd <= overlapStart) return;
        const left = ((overlapStart - start) / span) * 100;
        const width = ((overlapEnd - overlapStart) / span) * 100;
        const style = 'left:' + left.toFixed(4) + '%;width:' + width.toFixed(4) + '%;';
        const title = segmentTitle(record, overlapStart, overlapEnd);
        if (asButton) {
          html +=
            '<button type="button" class="' +
            className +
            ' ' +
            record.kind +
            '" style="' +
            style +
            '" title="' +
            esc(title) +
            '" aria-label="' +
            esc(title) +
            '"></button>';
        } else {
          html += '<span class="' + className + ' ' + record.kind + '" style="' + style + '"></span>';
        }
      });
    return html;
  }

  function splitHtml(stat) {
    return (
      '<span class="split-item real' +
      (stat.real > 0 ? '' : ' is-zero') +
      '"><i class="split-dot" aria-hidden="true"></i><span class="split-label">真机</span><b>' +
      fmtMs(stat.real) +
      '</b></span>' +
      '<span class="split-item sim' +
      (stat.sim > 0 ? '' : ' is-zero') +
      '"><i class="split-dot" aria-hidden="true"></i><span class="split-label">模拟机</span><b>' +
      fmtMs(stat.sim) +
      '</b></span>'
    );
  }

  /* ---------- query-driven preview state ---------- */

  const query = new URLSearchParams(window.location.search);
  const queryDate = parseISODate(query.get('date'));
  const selectedDate = queryDate == null ? TODAY : queryDate;
  const focusMode = query.get('focus');
  if (focusMode === 'hero' || focusMode === 'form') document.body.classList.add('focus-' + focusMode);

  const queryView = query.get('view');
  const state = {
    mode: query.get('mode') === 'live' ? 'live' : 'any',
    anyView: queryView === 'calendar' ? 'calendar' : queryView === 'five' ? 'five' : 'five',
    selectedDate: selectedDate,
    windowStart: selectedDate,
    calMonth: startOfMonth(selectedDate),
    formType: 'real',
    formValues: { start: '13:47', takeoff: '', landing: '', shutdown: '16:37' },
    showErrors: false,
    drag: null
  };

  const queryMonth = /^(\d{4})-(\d{1,2})$/.exec(query.get('month') || '');
  if (queryMonth) {
    const d = new Date(Number(queryMonth[1]), Number(queryMonth[2]) - 1, 1);
    d.setHours(0, 0, 0, 0);
    state.calMonth = d.getTime();
  }

  const windowTime = parseTimeText(query.get('window'));
  if (windowTime != null) state.windowStart = selectedDate + windowTime * MINUTE;

  const formQuery = query.get('form') || 'real';
  if (formQuery === 'sim') {
    state.formType = 'sim';
    state.formValues = { start: '09:10', takeoff: '', landing: '', shutdown: '10:40' };
  } else if (formQuery === 'error') {
    state.formValues = { start: '13:47', takeoff: '14:02', landing: '', shutdown: '16:37' };
    state.showErrors = true;
  } else if (formQuery === 'complete') {
    state.formValues = { start: '13:47', takeoff: '14:02', landing: '16:17', shutdown: '16:37' };
  }

  /* ---------- DOM references ---------- */

  function $(id) {
    return document.getElementById(id);
  }

  const dom = {
    heroTotal: $('heroTotal'),
    heroMinutes: $('heroMinutes'),
    heroCount: $('heroCount'),
    heroSplit: $('heroSplit'),
    heroRange: $('heroRange'),
    heroRangeLabel: $('heroRangeLabel'),
    heroUpdatedLabel: $('heroUpdatedLabel'),
    heroKicker: $('heroKicker'),
    heroTag: $('heroTag'),
    heroFoot: $('heroFoot'),
    modeSwitch: $('modeSwitch'),
    modeLive: $('modeLive'),
    modeAny: $('modeAny'),
    livePanel: $('livePanel'),
    anyPanel: $('anyPanel'),
    calendarView: $('calendarView'),
    fiveView: $('fiveView'),
    timeline24: $('timeline24'),
    calTitle: $('calTitle'),
    calGrid: $('calGrid'),
    calPrev: $('calPrev'),
    calNext: $('calNext'),
    calToday: $('calToday'),
    backToCalendar: $('backToCalendar'),
    fiveRange: $('fiveRange'),
    fiveSub: $('fiveSub'),
    fiveRows: $('fiveRows'),
    dayPrev: $('dayPrev'),
    dayNext: $('dayNext'),
    dayToday: $('dayToday'),
    windowStrip: $('windowStrip'),
    stripTrack: $('stripTrack'),
    stripNow: $('stripNow'),
    stripDays: $('stripDays'),
    windowFrame: $('windowFrame'),
    windowHint: $('windowHint'),
    stat168: $('stat168'),
    stat168Sub: $('stat168Sub'),
    bars168: $('bars168'),
    split168: $('split168'),
    range168: $('range168'),
    statMonth: $('statMonth'),
    statMonthSub: $('statMonthSub'),
    monthStrip: $('monthStrip'),
    splitMonth: $('splitMonth'),
    rangeMonth: $('rangeMonth'),
    monthTag: $('monthTag'),
    formCard: document.querySelector('.v2-form'),
    flightForm: $('flightForm'),
    events: $('events'),
    formHint: $('formHint'),
    tabReal: $('tabReal'),
    tabSim: $('tabSim'),
    airCard: $('airCard'),
    airTime: $('airTime'),
    airFormula: $('airFormula'),
    flightTime: $('flightTime'),
    flightKind: $('flightKind'),
    computedNote: $('computedNote'),
    formError: $('formError'),
    saveBtn: $('saveBtn'),
    saveBtnText: $('saveBtnText'),
    formSecondary: $('formSecondary'),
    recordsCount: $('recordsCount'),
    recordsList: $('recordsList'),
    toastRegion: $('toastRegion')
  };

  /* ---------- hero: mode + any-24h explorer ---------- */

  function updateHeroMeta(context) {
    const isLive = context === 'live';
    document.body.dataset.heroMode = context;
    dom.modeSwitch.dataset.mode = state.mode;
    dom.modeLive.classList.toggle('is-active', state.mode === 'live');
    dom.modeAny.classList.toggle('is-active', state.mode === 'any');
    dom.modeLive.setAttribute('aria-pressed', String(state.mode === 'live'));
    dom.modeAny.setAttribute('aria-pressed', String(state.mode === 'any'));
    dom.livePanel.hidden = !isLive;
    dom.anyPanel.hidden = !(state.mode === 'any' && context !== 'live');
    dom.calendarView.hidden = !(state.mode === 'any' && context === 'calendar');
    dom.fiveView.hidden = !(state.mode === 'any' && context === 'five');

    if (isLive) {
      dom.heroKicker.textContent = 'ROLLING 24H WINDOW';
      $('stat24Title').textContent = '最近连续 24 小时';
      dom.heroTag.textContent = '连续滚动 · 非自然日';
      dom.heroRangeLabel.textContent = '统计区间';
      dom.heroUpdatedLabel.textContent = '更新于 ' + fmtHM(NOW);
      dom.heroFoot.innerHTML =
        '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6.2" stroke="currentColor" stroke-width="1.1"/><path d="M8 7.2V11M8 5.1V5.2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>' +
        '按「飞行时间 = 关车 − 开车」与窗口的实际重叠部分统计；每段按真机 / 模拟机着色。';
    } else if (context === 'calendar') {
      dom.heroKicker.textContent = 'PICK ANY 24 HOURS';
      $('stat24Title').textContent = '任意连续 24 小时';
      dom.heroTag.textContent = '月历选日 · 自选窗口';
      dom.heroRangeLabel.textContent = '统计区间';
      dom.heroUpdatedLabel.textContent = '选日即更新';
      dom.heroFoot.innerHTML =
        '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6.2" stroke="currentColor" stroke-width="1.1"/><path d="M8 7.2V11M8 5.1V5.2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>' +
        '点选一天 → 展开前后 5 天；再拖动 24H 选框，查看任意连续 24 小时。';
    } else {
      dom.heroKicker.textContent = 'PICK ANY 24 HOURS';
      $('stat24Title').textContent = '任意连续 24 小时';
      dom.heroTag.textContent = '拖动 24H 选框 · 可进入未来';
      dom.heroRangeLabel.textContent = '选框区间';
      dom.heroUpdatedLabel.textContent = '拖动即更新';
      dom.heroFoot.innerHTML =
        '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6.2" stroke="currentColor" stroke-width="1.1"/><path d="M8 7.2V11M8 5.1V5.2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>' +
        '拖动 24H 选框，上方总计与真机 / 模拟机拆分实时更新；两个未来日也保留横条。';
    }
  }

  function updateHeroValues(stat, start, end, context) {
    const totalMinutes = Math.round(stat.total / MINUTE);
    const nextText = fmtMinutes(totalMinutes);
    if (dom.heroTotal.textContent !== nextText) {
      dom.heroTotal.textContent = nextText;
      dom.heroTotal.classList.remove('is-bumping');
      // restart the small value transition
      void dom.heroTotal.offsetWidth;
      dom.heroTotal.classList.add('is-bumping');
    }
    dom.heroMinutes.textContent = String(totalMinutes);
    dom.heroCount.textContent = stat.count + ' 次飞行 · 空中 ' + fmtMs(stat.air);
    dom.heroSplit.innerHTML = splitHtml(stat);
    dom.heroRange.textContent = fmtDateTime(start) + ' → ' + fmtDateTime(end);
    updateHeroMeta(context);
  }

  function renderLive() {
    const start = NOW - DAY;
    const end = NOW;
    const stat = statsForRange(start, end);
    updateHeroValues(stat, start, end, 'live');
    const segments = segmentHtml(RECORDS, start, end, 'timeline-segment', true);
    dom.timeline24.innerHTML =
      segments ||
      '<span class="timeline-empty">这 24 小时还没有飞行记录</span>';
    dom.timeline24.setAttribute('aria-label', '最近 24 小时飞行时段，真机橙色，模拟机蓝色');
  }

  function renderCalendar() {
    const monthStart = state.calMonth;
    const d = new Date(monthStart);
    const year = d.getFullYear();
    const month = d.getMonth();
    dom.calTitle.textContent = year + ' 年 ' + (month + 1) + ' 月';
    const first = new Date(year, month, 1);
    first.setHours(0, 0, 0, 0);
    const offset = (first.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells = Math.ceil((offset + daysInMonth) / 7) * 7;
    let html = '';
    for (let i = 0; i < cells; i++) {
      const date = new Date(year, month, 1 + i - offset);
      date.setHours(0, 0, 0, 0);
      const ts = date.getTime();
      const inMonth = date.getMonth() === month && date.getFullYear() === year;
      const marks = dayMarks(ts);
      const isToday = ts === TODAY;
      const isSelected = ts === state.selectedDate;
      const isFuture = ts > TODAY;
      const classes = [
        'v2-cal-cell',
        inMonth ? '' : 'is-out',
        marks.real || marks.sim ? 'is-marked' : '',
        isToday ? 'is-today' : '',
        isSelected ? 'is-selected' : '',
        isFuture ? 'is-future' : ''
      ]
        .filter(Boolean)
        .join(' ');
      const markBits = (marks.real ? '<i class="real"></i>' : '') + (marks.sim ? '<i class="sim"></i>' : '');
      const labelBits = [fmtDate(ts), weekdayOf(ts)];
      if (isToday) labelBits.push('今天');
      if (isFuture) labelBits.push('未来');
      if (marks.real) labelBits.push('有真机记录');
      if (marks.sim) labelBits.push('有模拟机记录');
      html +=
        '<button type="button" class="' +
        classes +
        '" data-date="' +
        isoDate(ts) +
        '"' +
        (inMonth ? '' : ' disabled tabindex="-1"') +
        ' aria-label="' +
        esc(labelBits.join('，')) +
        '">' +
        '<span class="cal-num">' +
        date.getDate() +
        '</span>' +
        (isToday ? '<i class="cal-today-tag">今</i>' : '') +
        '<span class="cal-marks" aria-hidden="true">' +
        markBits +
        '</span>' +
        '</button>';
    }
    dom.calGrid.innerHTML = html;
  }

  function renderFive() {
    const selected = state.selectedDate;
    const stripStart = addDays(selected, -2);
    const stripEnd = addDays(stripStart, 5);
    const maxStart = stripEnd - DAY;
    state.windowStart = clamp(state.windowStart, stripStart, maxStart);
    const windowStart = state.windowStart;
    const windowEnd = windowStart + DAY;

    dom.fiveRange.textContent = fmtDate(addDays(selected, -2)) + ' – ' + fmtDate(addDays(selected, 2));
    dom.fiveSub.textContent =
      '选中 ' + fmtDate(selected) + ' ' + weekdayOf(selected) + (selected === TODAY ? ' · 今天' : '');

    let rowsHtml = '';
    for (let i = 0; i < 5; i++) {
      const dayStart = addDays(stripStart, i);
      const dayEnd = addDays(dayStart, 1);
      const stat = statsForRange(dayStart, dayEnd);
      const isToday = dayStart === TODAY;
      const isFuture = dayStart > TODAY;
      const isSelected = dayStart === selected;
      const segs = segmentHtml(RECORDS, dayStart, dayEnd, 'v2-five-seg', true);
      const emptyLabel = isFuture ? '未来 · 暂无记录' : '暂无记录';
      const rowClasses = [
        'v2-five-row',
        isSelected ? 'is-selected' : '',
        isToday ? 'is-today' : '',
        isFuture ? 'is-future' : ''
      ]
        .filter(Boolean)
        .join(' ');
      const dateSub = weekdayOf(dayStart) + (isToday ? ' · 今天' : '') + (isFuture ? ' · 未来' : '');
      const totalText = stat.total > 0 ? fmtMs(stat.total) : '—';
      let splitLine;
      if (stat.total > 0) {
        splitLine =
          '<span class="five-total-split">' +
          '<span class="ft real' +
          (stat.real > 0 ? '' : ' is-zero') +
          '">真 ' +
          fmtMs(stat.real) +
          '</span>' +
          '<span class="ft sim' +
          (stat.sim > 0 ? '' : ' is-zero') +
          '">模 ' +
          fmtMs(stat.sim) +
          '</span>' +
          '</span>';
      } else {
        splitLine =
          '<span class="five-total-split"><span class="is-zero">' +
          (isFuture ? '未来' : '无记录') +
          '</span></span>';
      }
      const nowLine =
        isToday && NOW >= dayStart && NOW < dayEnd
          ? '<i class="five-now" style="left:' + (((NOW - dayStart) / DAY) * 100).toFixed(3) + '%" aria-hidden="true"></i>'
          : '';
      rowsHtml +=
        '<div class="' +
        rowClasses +
        '" style="--i:' +
        i +
        '">' +
        '<div class="five-date"><b>' +
        fmtDate(dayStart) +
        '</b><span>' +
        dateSub +
        '</span></div>' +
        '<div class="v2-five-track' +
        (segs ? '' : ' is-empty') +
        '">' +
        (segs || '<span class="five-empty-label">' + emptyLabel + '</span>') +
        nowLine +
        '</div>' +
        '<div class="five-total' +
        (stat.total > 0 ? '' : ' is-empty') +
        '"><b>' +
        totalText +
        '</b>' +
        splitLine +
        '</div>' +
        '</div>';
    }
    dom.fiveRows.innerHTML = rowsHtml;

    dom.stripTrack.innerHTML = segmentHtml(RECORDS, stripStart, stripEnd, 'v2-strip-seg', false);
    if (NOW >= stripStart && NOW < stripEnd) {
      dom.stripNow.hidden = false;
      dom.stripNow.style.left = (((NOW - stripStart) / (5 * DAY)) * 100).toFixed(3) + '%';
    } else {
      dom.stripNow.hidden = true;
    }

    let daysHtml = '';
    for (let i = 0; i < 5; i++) {
      const dayStart = addDays(stripStart, i);
      const classes = [
        dayStart === selected ? 'is-selected' : '',
        dayStart === TODAY ? 'is-today' : '',
        dayStart > TODAY ? 'is-future' : ''
      ]
        .filter(Boolean)
        .join(' ');
      daysHtml +=
        '<span class="' +
        classes +
        '">' +
        fmtDate(dayStart) +
        ' · ' +
        weekdayOf(dayStart).replace('周', '') +
        '</span>';
    }
    dom.stripDays.innerHTML = daysHtml;

    updateWindowUI();
  }

  function updateWindowUI() {
    const selected = state.selectedDate;
    const stripStart = addDays(selected, -2);
    const stripEnd = addDays(stripStart, 5);
    const windowStart = clamp(state.windowStart, stripStart, stripEnd - DAY);
    const windowEnd = windowStart + DAY;
    state.windowStart = windowStart;
    dom.windowFrame.style.left = (((windowStart - stripStart) / (5 * DAY)) * 100).toFixed(4) + '%';
    dom.windowFrame.style.width = ((DAY / (5 * DAY)) * 100).toFixed(4) + '%';
    const valueNow = (windowStart - stripStart) / HOUR;
    dom.windowFrame.setAttribute('aria-valuemin', '0');
    dom.windowFrame.setAttribute('aria-valuemax', '96');
    dom.windowFrame.setAttribute('aria-valuenow', String(Math.round(valueNow * 4) / 4));
    dom.windowFrame.setAttribute('aria-valuetext', fmtDateTime(windowStart) + ' 至 ' + fmtDateTime(windowEnd));
    dom.windowHint.innerHTML =
      '窗尾 <b>' + fmtDateTime(windowEnd) + '</b>' + (windowEnd > NOW ? ' · 含未来时段' : '');
    const stat = statsForRange(windowStart, windowEnd);
    updateHeroValues(stat, windowStart, windowEnd, 'five');
  }

  function renderHero() {
    if (state.mode === 'live') {
      renderLive();
      updateHeroMeta('live');
      return;
    }
    if (state.anyView === 'calendar') {
      state.windowStart = state.selectedDate;
      const start = state.selectedDate;
      const end = addDays(start, 1);
      const stat = statsForRange(start, end);
      updateHeroValues(stat, start, end, 'calendar');
      renderCalendar();
      return;
    }
    const stripStart = addDays(state.selectedDate, -2);
    const stripEnd = addDays(stripStart, 5);
    state.windowStart = clamp(state.windowStart, stripStart, stripEnd - DAY);
    const stat = statsForRange(state.windowStart, state.windowStart + DAY);
    updateHeroMeta('five');
    updateHeroValues(stat, state.windowStart, state.windowStart + DAY, 'five');
    renderFive();
  }

  function openFiveForDate(ts) {
    state.selectedDate = ts;
    state.windowStart = ts;
    state.anyView = 'five';
    state.calMonth = startOfMonth(ts);
    state.mode = 'any';
    renderHero();
  }

  function selectToday() {
    state.selectedDate = TODAY;
    state.windowStart = TODAY;
    state.calMonth = startOfMonth(TODAY);
    if (state.anyView === 'calendar') {
      state.mode = 'any';
    }
    renderHero();
  }

  /* ---------- side cards ---------- */

  function renderSideCards() {
    const weekStart = NOW - 7 * DAY;
    const weekEnd = NOW;
    const weekStat = statsForRange(weekStart, weekEnd);
    dom.stat168.textContent = fmtMs(weekStat.total);
    dom.stat168Sub.textContent = weekStat.count + ' 次飞行 · 空中 ' + fmtMs(weekStat.air);
    dom.split168.innerHTML = splitHtml(weekStat);
    dom.range168.textContent = fmtDateTime(weekStart) + ' → ' + fmtDateTime(weekEnd);

    const buckets = [];
    let maxTotal = 0;
    for (let i = 0; i < 7; i++) {
      const start = weekStart + i * DAY;
      const end = start + DAY;
      const stat = statsForRange(start, end);
      buckets.push({ start: start, end: end, stat: stat });
      maxTotal = Math.max(maxTotal, stat.total);
    }
    dom.bars168.innerHTML = buckets
      .map(function (bucket, index) {
        const stat = bucket.stat;
        if (stat.total <= 0) {
          return '<span class="v2-bar is-zero" title="' + esc(fmtDateTime(bucket.start) + ' → ' + fmtDateTime(bucket.end) + '：无记录') + '"></span>';
        }
        const height = Math.max(5, (stat.total / maxTotal) * 42);
        const realHeight = stat.real > 0 ? Math.max(3, height * (stat.real / stat.total) - (stat.sim > 0 ? 1.5 : 0)) : 0;
        const simHeight = stat.sim > 0 ? Math.max(3, height * (stat.sim / stat.total)) : 0;
        const title =
          fmtDateTime(bucket.start) +
          ' → ' +
          fmtDateTime(bucket.end) +
          '：真机 ' +
          fmtMs(stat.real) +
          ' · 模拟机 ' +
          fmtMs(stat.sim);
        return (
          '<span class="v2-bar' +
          (index === 6 ? ' is-current' : '') +
          '" title="' +
          esc(title) +
          '">' +
          (realHeight > 0 ? '<i class="b-seg b-real" style="height:' + realHeight.toFixed(1) + 'px"></i>' : '') +
          (simHeight > 0 ? '<i class="b-seg b-sim" style="height:' + simHeight.toFixed(1) + 'px"></i>' : '') +
          '</span>'
        );
      })
      .join('');

    const monthStart = startOfMonth(NOW);
    const monthStat = statsForRange(monthStart, NOW);
    dom.monthTag.textContent = new Date(NOW).getMonth() + 1 + '月';
    dom.statMonth.textContent = fmtMs(monthStat.total);
    dom.statMonthSub.textContent = monthStat.count + ' 次飞行 · 空中 ' + fmtMs(monthStat.air);
    dom.splitMonth.innerHTML = splitHtml(monthStat);
    dom.rangeMonth.textContent = fmtDateTime(monthStart) + ' → ' + fmtDateTime(NOW);

    const year = new Date(NOW).getFullYear();
    const month = new Date(NOW).getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    let stripHtml = '';
    for (let day = 1; day <= daysInMonth; day++) {
      const dayStart = new Date(year, month, day).getTime();
      const stat = statsForRange(dayStart, addDays(dayStart, 1));
      const classes = ['month-cell', stat.total > 0 ? 'has-flight' : '', dayStart === TODAY ? 'is-today' : '', dayStart > TODAY ? 'is-future' : '']
        .filter(Boolean)
        .join(' ');
      let inner = '';
      if (stat.total > 0) {
        if (stat.real > 0) inner += '<span class="m-seg m-real" style="flex:' + Math.round(stat.real / MINUTE) + '"></span>';
        if (stat.sim > 0) inner += '<span class="m-seg m-sim" style="flex:' + Math.round(stat.sim / MINUTE) + '"></span>';
      }
      const title =
        fmtDate(dayStart) +
        '：真机 ' +
        fmtMs(stat.real) +
        ' · 模拟机 ' +
        fmtMs(stat.sim);
      stripHtml += '<span class="' + classes + '" title="' + esc(title) + '">' + inner + '</span>';
    }
    dom.monthStrip.innerHTML = stripHtml;
  }

  /* ---------- records list ---------- */

  function chainNode(record, ts, label) {
    const offset = Math.round((startOfDay(ts) - startOfDay(record.start)) / DAY);
    return (
      '<div class="chain-node"><b>' +
      fmtHM(ts) +
      (offset > 0 ? '<i class="day-plus">+' + offset + '</i>' : '') +
      '</b><span>' +
      label +
      '</span></div>'
    );
  }

  function recordChain(record) {
    const isCompleteReal = recordIsCompleteReal(record);
    if (!isCompleteReal) {
      return chainNode(record, record.start, '开车') + '<i class="chain-link"></i>' + chainNode(record, record.shutdown, '关车');
    }
    return (
      chainNode(record, record.start, '开车') +
      '<i class="chain-link"></i>' +
      chainNode(record, record.takeoff, '起飞') +
      '<i class="chain-link is-air"></i>' +
      chainNode(record, record.landing, '落地') +
      '<i class="chain-link"></i>' +
      chainNode(record, record.shutdown, '关车')
    );
  }

  function renderRecords() {
    const sorted = RECORDS.slice().sort(function (a, b) {
      return b.start - a.start;
    });
    dom.recordsCount.textContent = sorted.length + ' 条';
    dom.recordsList.innerHTML = sorted
      .map(function (record) {
        const day = new Date(record.start).getDate();
        const meta = new Date(record.start).getMonth() + 1 + '月 · ' + weekdayOf(record.start);
        const complete = recordIsCompleteReal(record);
        const typeNote = record.kind === 'sim' ? '不计空中' : complete ? '完整记录 · 含空中' : '仅开关车 · 未记录空中';
        const typeLabel = record.kind === 'sim' ? '模拟机' : '真机';
        const flight = fmtMs(record.shutdown - record.start);
        const air = complete ? fmtMs(record.landing - record.takeoff) : null;
        const aria = fmtDateTime(record.start) + ' 至 ' + fmtHM(record.shutdown) + '，' + typeLabel + '，飞行 ' + flight + (air ? '，空中 ' + air : '');
        return (
          '<article class="record v2-record' +
          (record.kind === 'sim' ? ' is-sim' : '') +
          '" data-id="' +
          record.id +
          '" aria-label="' +
          esc(aria) +
          '">' +
          '<div class="record-date"><span class="record-day">' +
          day +
          '</span><span class="record-meta">' +
          esc(meta) +
          '</span></div>' +
          '<div class="record-main">' +
          '<div class="record-tags"><span class="record-type ' +
          record.kind +
          '">' +
          typeLabel +
          '</span><span class="record-kind-note">' +
          typeNote +
          '</span></div>' +
          '<div class="chain" aria-hidden="true">' +
          recordChain(record) +
          '</div></div>' +
          '<div class="record-durs">' +
          '<span class="record-dur is-flight"><em>飞行</em><b>' +
          flight +
          '</b></span>' +
          (air ? '<span class="record-dur is-air"><em>空中</em><b>' + air + '</b></span>' : '') +
          '</div>' +
          '<div class="record-actions">' +
          '<button class="icon-btn" type="button" data-action="edit" aria-label="编辑 ' +
          esc(fmtDateTime(record.start)) +
          ' 的记录" title="编辑记录">' +
          ICON_EDIT +
          '</button>' +
          '<button class="icon-btn" type="button" data-action="delete" aria-label="删除 ' +
          esc(fmtDateTime(record.start)) +
          ' 的记录" title="删除记录">' +
          ICON_TRASH +
          '</button>' +
          '</div>' +
          '</article>'
        );
      })
      .join('');
  }

  /* ---------- form ---------- */

  const EVENT_SPECS = [
    { key: 'start', cn: '开车', en: 'ENGINE ON', cls: 'is-flight' },
    { key: 'takeoff', cn: '起飞', en: 'TAKEOFF', cls: 'is-air is-optional', optional: true },
    { key: 'landing', cn: '落地', en: 'LANDING', cls: 'is-air is-optional', optional: true },
    { key: 'shutdown', cn: '关车', en: 'ENGINE OFF', cls: 'is-flight' }
  ];

  function renderEvents() {
    dom.events.innerHTML = EVENT_SPECS.map(function (spec) {
      return (
        '<div class="event-row ' +
        spec.cls +
        '" data-event="' +
        spec.key +
        '">' +
        '<div class="event-rail" aria-hidden="true"><span class="event-dot"></span></div>' +
        '<label class="event-label" for="' +
        spec.key +
        'Time"><span class="event-cn">' +
        spec.cn +
        (spec.optional ? '<span class="opt-pill">选填</span>' : '') +
        '</span><span class="event-en">' +
        spec.en +
        '</span></label>' +
        '<div class="event-time"><input class="time-input" id="' +
        spec.key +
        'Time" name="' +
        spec.key +
        'Time" type="text" inputmode="numeric" maxlength="5" placeholder="--:--" autocomplete="off" spellcheck="false" aria-label="' +
        spec.cn +
        '时间，24 小时制，例如 09:30" value="' +
        esc(state.formValues[spec.key] || '') +
        '"></div>' +
        '<div class="event-date"><input class="date-input" id="' +
        spec.key +
        'Date" name="' +
        spec.key +
        'Date" type="text" maxlength="10" placeholder="今天 · 自动" autocomplete="off" spellcheck="false" aria-label="' +
        spec.cn +
        '日期，格式 YYYY-MM-DD，留空则为今天" value=""><button type="button" class="date-picker-btn" data-picker="' +
        spec.key +
        '" aria-label="选择' +
        spec.cn +
        '日期" title="选择日期">' +
        ICON_CAL +
        '</button></div></div>'
      );
    }).join('');
  }

  function readTimeInputs() {
    const values = {};
    EVENT_SPECS.forEach(function (spec) {
      const input = document.getElementById(spec.key + 'Time');
      values[spec.key] = input ? input.value : '';
    });
    return values;
  }

  function parseFormTimes(values) {
    const parsed = {};
    EVENT_SPECS.forEach(function (spec) {
      parsed[spec.key] = parseTimeText(values[spec.key]);
    });
    return parsed;
  }

  function computeFormState() {
    const values = readTimeInputs();
    state.formValues = values;
    const t = parseFormTimes(values);
    const isSim = state.formType === 'sim';
    let flightMs = null;
    if (t.start != null && t.shutdown != null) {
      let diff = (t.shutdown - t.start) * MINUTE;
      if (diff < 0) diff += DAY;
      flightMs = diff;
    }
    let airMs = null;
    if (!isSim && t.takeoff != null && t.landing != null) {
      let diff = (t.landing - t.takeoff) * MINUTE;
      if (diff < 0) diff += DAY;
      airMs = diff;
    }
    const fields = new Set();
    const errors = [];
    if (t.start == null) {
      fields.add('start');
      errors.push('请填写开车时间。');
    }
    if (t.shutdown == null) {
      fields.add('shutdown');
      errors.push('请填写关车时间。');
    }
    if (!isSim) {
      const hasTakeoff = t.takeoff != null;
      const hasLanding = t.landing != null;
      if (hasTakeoff !== hasLanding) {
        const missingKey = hasTakeoff ? 'landing' : 'takeoff';
        fields.add(missingKey);
        errors.push(
          '起飞与落地需成对填写：请补全' + (missingKey === 'takeoff' ? '起飞' : '落地') + '时间。'
        );
      }
    }
    return { values: values, times: t, flightMs: flightMs, airMs: airMs, errors: errors, errorFields: fields, isSim: isSim };
  }

  function renderFormUI() {
    const computed = computeFormState();
    const isSim = computed.isSim;
    dom.formCard.dataset.type = state.formType;
    dom.tabReal.classList.toggle('is-active', !isSim);
    dom.tabSim.classList.toggle('is-active', isSim);
    dom.tabReal.setAttribute('aria-selected', String(!isSim));
    dom.tabSim.setAttribute('aria-selected', String(isSim));
    dom.tabReal.setAttribute('tabindex', isSim ? '-1' : '0');
    dom.tabSim.setAttribute('tabindex', isSim ? '0' : '-1');

    dom.formHint.textContent = isSim
      ? '模拟机只记录开车与关车；时长全部计入飞行时间，不计空中时间。'
      : '只填开车与关车即可保存；起飞、落地为选填，但必须成对填写。';

    dom.flightTime.textContent = computed.flightMs == null ? '--:--' : fmtMs(computed.flightMs);
    dom.airTime.textContent = computed.airMs == null ? '--:--' : fmtMs(computed.airMs);
    dom.airCard.classList.toggle('is-unset', computed.airMs == null);

    const pairIncomplete =
      !isSim && (computed.times.takeoff != null) !== (computed.times.landing != null);
    if (isSim) {
      dom.airFormula.textContent = '模拟机不计空中时间';
    } else if (pairIncomplete) {
      dom.airFormula.textContent = computed.times.takeoff != null ? '请补全落地时间' : '请补全起飞时间';
    } else if (computed.airMs != null) {
      dom.airFormula.textContent = '落地 − 起飞';
    } else {
      dom.airFormula.textContent = '起飞与落地成对填写后计算';
    }

    dom.flightKind.textContent = isSim ? '模拟机' : '真机';
    dom.saveBtnText.textContent = isSim ? '保存模拟机记录' : '保存真机记录';

    if (isSim) {
      dom.computedNote.textContent = '模拟机时长全部计入飞行时间，不计空中时间。';
    } else if (pairIncomplete) {
      dom.computedNote.textContent = '起飞与落地需成对填写；补齐后才会计算空中时间。';
    } else if (computed.airMs != null) {
      dom.computedNote.textContent = '真机记录：飞行时间与空中时间都将参与统计；空中时间作为辅助指标。';
    } else if (computed.flightMs != null) {
      dom.computedNote.textContent = '只填开车与关车即可保存为真机记录；本次未记录空中时间。';
    } else {
      dom.computedNote.textContent = '填写开车与关车后即可计算飞行时间。';
    }

    const errors = computed.errors;
    document.querySelectorAll('.event-row.has-error').forEach(function (row) {
      row.classList.remove('has-error');
    });
    if (state.showErrors && errors.length) {
      computed.errorFields.forEach(function (key) {
        const row = document.querySelector('.event-row[data-event="' + key + '"]');
        if (row) row.classList.add('has-error');
      });
      dom.formError.hidden = false;
      dom.formError.textContent = errors.join(' ');
    } else {
      dom.formError.hidden = true;
      dom.formError.textContent = '';
    }
    if (state.showErrors && errors.length === 0) state.showErrors = false;
  }

  function setFormType(type) {
    state.formType = type === 'sim' ? 'sim' : 'real';
    state.showErrors = false;
    renderFormUI();
  }

  /* ---------- toast ---------- */

  let toastTimer = null;

  function showToast(message) {
    if (!dom.toastRegion) return;
    dom.toastRegion.innerHTML =
      '<div class="toast"><span class="toast-icon">' + CHECK_ICON + '</span><span></span></div>';
    const toast = dom.toastRegion.firstElementChild;
    toast.lastElementChild.textContent = message;
    window.requestAnimationFrame(function () {
      toast.classList.add('is-show');
    });
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toast.classList.remove('is-show');
      setTimeout(function () {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 350);
    }, 2400);
  }

  /* ---------- interactions ---------- */

  function bindEvents() {
    dom.modeLive.addEventListener('click', function () {
      state.mode = 'live';
      renderHero();
    });
    dom.modeAny.addEventListener('click', function () {
      if (state.mode === 'live') {
        state.anyView = 'calendar';
        state.selectedDate = TODAY;
        state.windowStart = TODAY;
        state.calMonth = startOfMonth(TODAY);
      }
      state.mode = 'any';
      renderHero();
    });

    dom.calPrev.addEventListener('click', function () {
      state.calMonth = startOfMonth(addDays(state.calMonth, -1));
      renderCalendar();
    });
    dom.calNext.addEventListener('click', function () {
      const current = new Date(state.calMonth);
      state.calMonth = new Date(current.getFullYear(), current.getMonth() + 1, 1).getTime();
      renderCalendar();
    });
    dom.calToday.addEventListener('click', selectToday);
    dom.calGrid.addEventListener('click', function (event) {
      const cell = event.target.closest('.v2-cal-cell');
      if (!cell || cell.disabled) return;
      const ts = parseISODate(cell.dataset.date);
      if (ts == null) return;
      openFiveForDate(ts);
    });

    dom.backToCalendar.addEventListener('click', function () {
      state.anyView = 'calendar';
      state.windowStart = state.selectedDate;
      renderHero();
    });
    dom.dayPrev.addEventListener('click', function () {
      const next = addDays(state.selectedDate, -1);
      state.selectedDate = next;
      state.windowStart = next;
      state.calMonth = startOfMonth(next);
      state.anyView = 'five';
      state.mode = 'any';
      renderHero();
    });
    dom.dayNext.addEventListener('click', function () {
      const next = addDays(state.selectedDate, 1);
      state.selectedDate = next;
      state.windowStart = next;
      state.calMonth = startOfMonth(next);
      state.anyView = 'five';
      state.mode = 'any';
      renderHero();
    });
    dom.dayToday.addEventListener('click', function () {
      state.selectedDate = TODAY;
      state.windowStart = TODAY;
      state.calMonth = startOfMonth(TODAY);
      state.anyView = 'five';
      state.mode = 'any';
      renderHero();
    });

    // ---- draggable 24h window frame ----
    function stripGeometry() {
      const stripStart = addDays(state.selectedDate, -2);
      return {
        stripStart: stripStart,
        stripEnd: addDays(stripStart, 5),
        track: dom.stripTrack.getBoundingClientRect()
      };
    }

    dom.windowFrame.addEventListener('pointerdown', function (event) {
      if (event.button != null && event.button !== 0) return;
      const geo = stripGeometry();
      if (!geo.track.width) return;
      event.preventDefault();
      state.drag = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startWindowStart: state.windowStart,
        stripStart: geo.stripStart,
        stripEnd: geo.stripEnd,
        trackWidth: geo.track.width
      };
      dom.windowFrame.classList.add('is-dragging');
      try {
        dom.windowFrame.setPointerCapture(event.pointerId);
      } catch (err) {
        /* pointer capture is a progressive enhancement */
      }
    });

    dom.windowFrame.addEventListener('pointermove', function (event) {
      if (!state.drag || state.drag.pointerId !== event.pointerId) return;
      const dx = event.clientX - state.drag.startX;
      const deltaMs = (dx / state.drag.trackWidth) * (5 * DAY);
      const raw = state.drag.startWindowStart + deltaMs;
      const snapped = Math.round(raw / (15 * MINUTE)) * (15 * MINUTE);
      const next = clamp(snapped, state.drag.stripStart, state.drag.stripEnd - DAY);
      if (next !== state.windowStart) {
        state.windowStart = next;
        updateWindowUI();
      }
    });

    function endDrag(event) {
      if (!state.drag) return;
      if (event && state.drag.pointerId !== event.pointerId) return;
      state.drag = null;
      dom.windowFrame.classList.remove('is-dragging');
      try {
        dom.windowFrame.releasePointerCapture(event.pointerId);
      } catch (err) {
        /* ignore */
      }
    }
    dom.windowFrame.addEventListener('pointerup', endDrag);
    dom.windowFrame.addEventListener('pointercancel', endDrag);
    dom.windowFrame.addEventListener('lostpointercapture', function () {
      if (state.drag) {
        state.drag = null;
        dom.windowFrame.classList.remove('is-dragging');
      }
    });

    dom.windowFrame.addEventListener('keydown', function (event) {
      const geo = stripGeometry();
      const step = event.shiftKey ? HOUR : 15 * MINUTE;
      let next = state.windowStart;
      if (event.key === 'ArrowLeft') next -= step;
      else if (event.key === 'ArrowRight') next += step;
      else if (event.key === 'Home') next = geo.stripStart;
      else if (event.key === 'End') next = geo.stripEnd - DAY;
      else return;
      event.preventDefault();
      state.windowStart = clamp(next, geo.stripStart, geo.stripEnd - DAY);
      updateWindowUI();
    });

    // ---- form ----
    dom.tabReal.addEventListener('click', function () {
      setFormType('real');
    });
    dom.tabSim.addEventListener('click', function () {
      setFormType('sim');
    });
    function onTabKey(event) {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      const next = state.formType === 'real' ? 'sim' : 'real';
      setFormType(next);
      (next === 'sim' ? dom.tabSim : dom.tabReal).focus();
    }
    dom.tabReal.addEventListener('keydown', onTabKey);
    dom.tabSim.addEventListener('keydown', onTabKey);

    dom.flightForm.addEventListener('input', function (event) {
      if (event.target && event.target.classList.contains('time-input')) {
        renderFormUI();
      }
    });
    dom.flightForm.addEventListener('focusin', function (event) {
      if (event.target && event.target.classList.contains('date-input')) {
        // date fields are visual in this preview; focus is fine.
      }
    });
    dom.flightForm.addEventListener('click', function (event) {
      const picker = event.target.closest('.date-picker-btn');
      if (!picker) return;
      const row = picker.closest('.event-row');
      const input = row && row.querySelector('.date-input');
      if (input) input.focus();
    });
    dom.flightForm.addEventListener('submit', function (event) {
      event.preventDefault();
      const computed = computeFormState();
      if (computed.errors.length) {
        state.showErrors = true;
        renderFormUI();
        return;
      }
      state.showErrors = false;
      renderFormUI();
      showToast(
        state.formType === 'sim'
          ? '设计预览：模拟机记录校验通过（正式版会保存到本机）'
          : '设计预览：记录校验通过（正式版会保存到本机）'
      );
    });
    dom.formSecondary.addEventListener('click', function () {
      EVENT_SPECS.forEach(function (spec) {
        const time = document.getElementById(spec.key + 'Time');
        const date = document.getElementById(spec.key + 'Date');
        if (time) time.value = '';
        if (date) date.value = '';
      });
      state.showErrors = false;
      renderFormUI();
      const start = document.getElementById('startTime');
      if (start) start.focus();
    });

    // ---- records (preview-only feedback) ----
    dom.recordsList.addEventListener('click', function (event) {
      const button = event.target.closest('[data-action]');
      if (!button) return;
      showToast(
        button.dataset.action === 'edit'
          ? '设计预览：正式版会载入这条记录进行编辑'
          : '设计预览：正式版会弹出删除确认'
      );
    });
  }

  /* ---------- boot ---------- */

  renderEvents();
  renderRecords();
  renderSideCards();
  renderFormUI();
  renderHero();
  bindEvents();

  // Re-render after fonts settle so the first screenshots use final metrics.
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () {
      // no-op: layout is CSS-driven; kept for future measurement-based motion
    });
  }
})();
