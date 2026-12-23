/*!
 * SkyLog · application controller
 * Wires the pure engines to the page, owns the clock, and keeps the form,
 * records, live figures and overlays in sync.
 *
 * Extension points for future features:
 *  - window.SkyLog.app.store: the shared record store (subscribe/add/update/remove)
 *  - window.SkyLog.Calc / Entry / Time: pure, unit-tested engines
 *  - the record schema preserves unknown extra fields
 */
(function () {
  'use strict';

  var SkyLog = window.SkyLog || {};
  var Time = SkyLog.Time;
  var Entry = SkyLog.Entry;
  var Calc = SkyLog.Calc;
  var Store = SkyLog.Store;
  var Demo = SkyLog.Demo;

  if (!Time || !Entry || !Calc || !Store || !Demo) {
    if (window.console) console.error('SkyLog failed to load its core modules.');
    return;
  }

  var FIELDS = Entry.FIELDS;
  var params = new URLSearchParams(window.location.search);
  var demoMode = params.get('demo') === '1';
  var demoPrefill = demoMode && params.get('prefill') !== '0';
  var DEMO_SUFFIX = '（演示模式，刷新后重置）';
  var PREFS_KEY = 'skylog.prefs.v2';
  var FEEDBACK_MAX = 1200;
  // Direct feedback relay (Formspree). Replace with your own form endpoint,
  // e.g. 'https://formspree.io/f/xxxxxxxx', or set the form's
  // data-feedback-endpoint / window.SKYLOG_FEEDBACK_ENDPOINT override.
  var FEEDBACK_ENDPOINT = 'https://formspree.io/f/mkjbpqvy';
  var reducedMotion = Boolean(
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  var ICON_EDIT =
    '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4.5 19.5L8.7 18.5L19 8.2C19.6 7.6 19.6 6.7 19 6.1L17.9 5C17.3 4.4 16.4 4.4 15.8 5L5.5 15.3L4.5 19.5Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M13.8 6.8L17.2 10.2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
  var ICON_TRASH =
    '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4.5 7H19.5M9.5 7V4.8C9.5 4.2 9.9 3.8 10.5 3.8H13.5C14.1 3.8 14.5 4.2 14.5 4.8V7M7 7L7.7 18.2C7.75 19.2 8.55 20 9.55 20H14.45C15.45 20 16.25 19.2 16.3 18.2L17 7M10.2 10.7V16.2M13.8 10.7V16.2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var ICON_CHECK =
    '<svg viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M2.4 6.2L4.9 8.6L9.6 3.4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var ICON_PLUS =
    '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 5.5V18.5M5.5 12H18.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';

  function byId(id) {
    return document.getElementById(id);
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function demoMessage(message) {
    return demoMode ? message + DEMO_SUFFIX : message;
  }

  var dom = {
    header: byId('siteHeader'),
    headerDate: byId('headerDate'),
    headerTime: byId('headerTime'),
    heroValueRow: document.querySelector('.hero-value-row'),
    heroCard: byId('heroCard'),
    stat24Title: byId('stat24Title'),
    heroKicker: byId('heroKicker'),
    heroTag: byId('heroTag'),
    heroSplit: byId('heroSplit'),
    heroRangeLabel: byId('heroRangeLabel'),
    heroRange: document.querySelector('.hero-range'),
    heroUpdatedLabel: byId('heroUpdatedLabel'),
    heroFootText: byId('heroFootText'),
    modeSwitch: byId('modeSwitch'),
    modeLive: byId('modeLive'),
    modeAny: byId('modeAny'),
    modeAny168: byId('modeAny168'),
    livePanel: byId('livePanel'),
    anyPanel: byId('anyPanel'),
    calendarView: byId('calendarView'),
    fiveView: byId('fiveView'),
    calTitle: byId('calTitle'),
    calSub: byId('calSub'),
    calHint: byId('calHint'),
    calGrid: byId('calGrid'),
    calPrev: byId('calPrev'),
    calNext: byId('calNext'),
    calToday: byId('calToday'),
    backToCalendar: byId('backToCalendar'),
    fiveRange: byId('fiveRange'),
    fiveSub: byId('fiveSub'),
    fiveRows: byId('fiveRows'),
    dayPrev: byId('dayPrev'),
    dayNext: byId('dayNext'),
    dayToday: byId('dayToday'),
    windowStrip: byId('windowStrip'),
    windowBox: byId('windowBox'),
    stripTrack: byId('stripTrack'),
    stripNow: byId('stripNow'),
    stripDays: byId('stripDays'),
    windowFrameLabel: byId('windowFrameLabel'),
    windowFrame: byId('windowFrame'),
    windowHint: byId('windowHint'),
    windowTools: byId('windowTools'),
    frameTag: byId('frameTag'),
    statsGrid: byId('overview'),
    timeline24: byId('timeline24'),
    bars168: byId('bars168'),
    monthStrip: byId('monthStrip'),
    stat24: byId('stat24'),
    stat24Minutes: byId('stat24Minutes'),
    stat24Count: byId('stat24Count'),
    range24: byId('range24'),
    updatedAt: byId('updatedAt'),
    stat168: byId('stat168'),
    stat168Title: byId('stat168Title'),
    stat168Sub: byId('stat168Sub'),
    split168: byId('split168'),
    range168: byId('range168'),
    weekCard: byId('weekCard'),
    weekKicker: byId('weekKicker'),
    weekModeBtns: Array.prototype.slice.call(document.querySelectorAll('.week-mode-btn')),
    weekToggle: byId('weekToggle'),
    weekTag: byId('weekTag'),
    weekBarUnit: byId('weekBarUnit'),
    weekFootMode: byId('weekFootMode'),
    weekDetail: byId('weekDetail'),
    weekDetailKicker: byId('weekDetailKicker'),
    weekDetailTitle: byId('weekDetailTitle'),
    weekDetailHint: byId('weekDetailHint'),
    weekRows: byId('weekRows'),
    statMonth: byId('statMonth'),
    statMonthSub: byId('statMonthSub'),
    splitMonth: byId('splitMonth'),
    monthCard: byId('monthCard'),
    monthTag: byId('monthTag'),
    monthToggle: byId('monthToggle'),
    monthDetail: byId('monthDetail'),
    monthCalView: byId('monthCalView'),
    monthDayView: byId('monthDayView'),
    monthDetailGrid: byId('monthDetailGrid'),
    monthDayTip: byId('monthDayTip'),
    rangeMonth: byId('rangeMonth'),
    formCard: byId('new-log'),
    form: byId('flightForm'),
    formKicker: byId('formKicker'),
    formTitleText: byId('formTitleText'),
    editingTag: byId('editingTag'),
    formHint: byId('formHint') || document.querySelector('.form-hint'),
    formMark: document.querySelector('.form-mark'),
    tabReal: byId('tabReal'),
    tabSim: byId('tabSim'),
    rollNote: byId('rollNote'),
    computed: byId('computed') || document.querySelector('.computed'),
    airCard: byId('airCard'),
    flightCard: byId('flightCard'),
    airTime: byId('airTime'),
    airFormula: byId('airFormula'),
    flightTime: byId('flightTime'),
    computedNote: byId('computedNote'),
    flightKind: byId('flightKind'),
    formError: byId('formError'),
    rolloverPrompt: byId('rolloverPrompt'),
    rolloverText: byId('rolloverText'),
    rolloverApply: byId('rolloverApply'),
    rolloverDismiss: byId('rolloverDismiss'),
    saveBtn: byId('saveBtn'),
    saveBtnText: byId('saveBtnText'),
    formSecondary: byId('formSecondary'),
    recordsList: byId('recordsList'),
    recordsEmpty: byId('recordsEmpty'),
    recordsCount: byId('recordsCount'),
    sortNote: document.querySelector('.sort-note'),
    demoChip: byId('demoChip'),
    emptyDemoLink: byId('emptyDemoLink'),
    deleteDialog: byId('deleteDialog'),
    deleteDialogText: byId('deleteDialogText'),
    deleteCancel: byId('deleteCancel'),
    deleteConfirm: byId('deleteConfirm'),
    rewardOpen: byId('rewardOpen'),
    rewardDialog: byId('rewardDialog'),
    rewardClose: byId('rewardClose'),
    rewardDone: byId('rewardDone'),
    rewardQr: byId('rewardQr'),
    rewardQrFallback: byId('rewardQrFallback'),
    rewardPayNote: byId('rewardPayNote'),
    rewardAmountBtns: Array.prototype.slice.call(document.querySelectorAll('#rewardAmounts [data-amount]')),
    toastRegion: byId('toastRegion'),
    chartTip: byId('chartTip'),
    statsDock: byId('statsDock'),
    siteFooter: document.querySelector('.site-footer'),
    dock24: byId('dock24'),
    dock168: byId('dock168'),
    dock168Label: byId('dock168Label'),
    dockMonth: byId('dockMonth'),
    saveStatus: byId('saveStatus'),
    saveStatusText: byId('saveStatusText'),
    tzLabel: byId('tzLabel'),
    feedbackForm: byId('feedbackForm'),
    feedbackText: byId('feedbackText'),
    feedbackContact: byId('feedbackContact'),
    feedbackSubmit: byId('feedbackSubmit'),
    feedbackGotcha: byId('feedbackGotcha'),
    feedbackStatus: byId('feedbackStatus'),
    feedbackError: byId('feedbackError'),
    feedbackChars: byId('feedbackChars'),
    navLinks: Array.prototype.slice.call(document.querySelectorAll('.nav-link')),
    sections: ['overview', 'new-log', 'records'].map(byId)
  };

  var fieldEls = {};
  FIELDS.forEach(function (field) {
    fieldEls[field.key] = {
      row: document.querySelector('.event-row[data-event="' + field.key + '"]'),
      time: byId(field.key + 'Time'),
      date: byId(field.key + 'Date'),
      picker: byId(field.key + 'Picker'),
      pickerBtn: document.querySelector('[data-picker="' + field.key + '"]')
    };
  });

  /* ---------- Store ---------- */

  var store;
  if (demoMode) {
    store = Store.createStore({
      key: 'skylog.demo.v1',
      storage: Store.createMemoryStorage(),
      initialRecords: Demo.createDemoEntries(Date.now())
    });
  } else {
    store = Store.createStore();
  }

  var records = store.getRecords();
  var editingId = null;
  var errorVisible = false;
  var pendingRollover = null;
  var highlightId = null;
  var lastMinute = -1;
  var pendingDeleteId = null;
  var selectedRewardAmount = 5;
  var rewardQrReady = false;
  var toastTimer = null;
  var toastRemoveTimer = null;
  var scrollRaf = null;
  var lastSaveAt = 0;
  var weekHover = false;
  var weekFocus = false;
  var weekPinned = false;
  var weekSuppressed = false;
  var weekOpen = false;
  var weekHoverTimer = null;
  var monthHover = false;
  var monthFocus = false;
  var monthPinned = false;
  var monthSuppressed = false;
  var monthOpen = false;
  var monthHoverTimer = null;
  var monthDayViewDate = null;
  var monthDayModels = {};
  var monthDayTipKey = null;
  var monthDayTipHideTimer = null;
  var activeTipSeg = null;
  var tipPinned = null;
  var tipHideTimer = null;
  var hoverNoneQuery = window.matchMedia ? window.matchMedia('(hover: none)') : null;
  var formType = 'real';
  var view24 = 'live';
  var anyView = 'calendar';
  var anyDate = null;
  var anyWindowStart = null;
  var calMonth = null;
  var anyInitialized = false;
  var anyDrag = null;
  var navIntent = null;
  var navIntentAt = 0;
  var weekMode = 'calendar';
  var feedbackSending = false;

  if (!demoMode) {
    try {
      var savedPrefs = JSON.parse(window.localStorage.getItem(PREFS_KEY) || 'null');
      if (savedPrefs && (savedPrefs.weekMode === 'calendar' || savedPrefs.weekMode === 'rolling')) {
        weekMode = savedPrefs.weekMode;
      }
    } catch (err) {
      // Preferences are optional; a blocked localStorage should never block the app.
    }
  }

  /* ---------- Small helpers ---------- */

  function nowMs() {
    return Date.now();
  }

  function setComputedEmpty(empty) {
    dom.computed.classList.toggle('is-empty', empty);
  }

  function formatFlightCount(count) {
    return count + ' 次飞行';
  }

  function dayOffsetFromStart(record, ts) {
    return Math.round((Time.startOfDay(ts) - Time.startOfDay(record.start)) / Time.DAY_MS);
  }

  function findRecord(id) {
    for (var i = 0; i < records.length; i++) {
      if (records[i].id === id) return records[i];
    }
    return null;
  }

  function recordTimeInfo(record, ts) {
    var startDay = Time.startOfDay(record.start);
    var day = Time.startOfDay(ts);
    var diff = Math.round((day - startDay) / Time.DAY_MS);
    var dayLabel = diff === 0 ? '' : diff === 1 ? '次日' : Time.formatMonthDay(ts);
    return {
      dayLabel: dayLabel,
      clock: Time.formatClock(ts),
      text: (dayLabel ? dayLabel + ' ' : '') + Time.formatClock(ts)
    };
  }

  function recordKind(record) {
    return record && record.kind === 'sim' ? 'sim' : 'real';
  }

  function recordHasAir(record) {
    return Boolean(
      recordKind(record) === 'real' &&
        Number.isFinite(record.takeoff) &&
        Number.isFinite(record.landing)
    );
  }

  function kindLabel(record) {
    return recordKind(record) === 'sim' ? '模拟机' : '真机';
  }

  function splitMarkup(stat) {
    var real = Number(stat.realMinutes) || 0;
    var sim = Number(stat.simMinutes) || 0;
    return (
      '<span class="split-item real' +
      (real > 0 ? '' : ' is-zero') +
      '"><i class="split-dot" aria-hidden="true"></i><span class="split-label">真机</span><b>' +
      Time.formatHM(real).text +
      '</b></span>' +
      '<span class="split-item sim' +
      (sim > 0 ? '' : ' is-zero') +
      '"><i class="split-dot" aria-hidden="true"></i><span class="split-label">模拟机</span><b>' +
      Time.formatHM(sim).text +
      '</b></span>'
    );
  }

  function shiftMonth(monthStart, delta) {
    var d = new Date(monthStart);
    return new Date(d.getFullYear(), d.getMonth() + delta, 1, 0, 0, 0, 0).getTime();
  }

  function sameDay(a, b) {
    return Time.startOfDay(a) === Time.startOfDay(b);
  }

  /* ---------- Arbitrary-window configuration ---------- */

  function isAnyView() {
    return view24 === 'any' || view24 === 'any168';
  }

  function isAny168() {
    return view24 === 'any168';
  }

  function anySpanMs() {
    return isAny168() ? Time.WEEK_MS : Time.DAY_MS;
  }

  function anyRowCount() {
    return isAny168() ? 8 : 5;
  }

  function anyStripStart(selected) {
    return isAny168() ? selected : Time.addDays(selected, -2);
  }

  function anyStripEnd(selected) {
    return Time.addDays(anyStripStart(selected), anyRowCount());
  }

  function anyWindowBounds(selected) {
    var span = anySpanMs();
    var stripStart = anyStripStart(selected);
    var stripEnd = anyStripEnd(selected);
    return {
      span: span,
      stripStart: stripStart,
      stripEnd: stripEnd,
      minStart: stripStart,
      maxStart: stripEnd - span
    };
  }

  function anyRowDay(selected, index) {
    return Time.addDays(anyStripStart(selected), index);
  }

  function anySelectedRowIndex() {
    return isAny168() ? 0 : 2;
  }

  /* ---------- 7-day card view helpers ---------- */

  function currentWeekData(stats) {
    if (weekMode === 'calendar' && stats.calendarWeek) {
      return {
        mode: 'calendar',
        window: stats.calendarWeek.window,
        buckets: stats.calendarWeek.buckets,
        start: stats.calendarWeek.start,
        end: stats.calendarWeek.end
      };
    }
    return {
      mode: 'rolling',
      window: stats.window168,
      buckets: stats.buckets,
      start: stats.window168.start,
      end: stats.window168.end
    };
  }

  function weekDetailLabel() {
    return weekMode === 'calendar' ? '逐日飞行时段' : '逐 24 小时飞行时段';
  }

  function saveWeekModePreference() {
    if (demoMode) return;
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify({ weekMode: weekMode }));
    } catch (err) {
      // Preferences are optional.
    }
  }

  function feedbackEndpoint() {
    if (typeof window.SKYLOG_FEEDBACK_ENDPOINT === 'string') {
      var override = window.SKYLOG_FEEDBACK_ENDPOINT.trim();
      if (override) return override;
    }
    if (dom.feedbackForm) {
      var attr = dom.feedbackForm.getAttribute('data-feedback-endpoint');
      if (attr && attr.trim()) return attr.trim();
    }
    return FEEDBACK_ENDPOINT.trim();
  }

  function isCoarsePointer() {
    return Boolean(hoverNoneQuery && hoverNoneQuery.matches);
  }

  function isFocusVisible(el) {
    try {
      return el.matches(':focus-visible');
    } catch (err) {
      return true;
    }
  }

  function readForm() {
    var input = {};
    FIELDS.forEach(function (field) {
      var els = fieldEls[field.key];
      input[field.key] = {
        time: els.time.value,
        date: els.date.value
      };
    });
    return input;
  }

  function writeForm(input) {
    FIELDS.forEach(function (field) {
      var els = fieldEls[field.key];
      var value = (input && input[field.key]) || {};
      els.time.value = value.time || '';
      els.date.value = value.date || '';
      els.picker.value = '';
    });
  }

  function formInputFromRecord(record) {
    var input = {};
    FIELDS.forEach(function (field) {
      var ts = record[field.key];
      if (Number.isFinite(ts)) {
        input[field.key] = {
          time: Time.formatClock(ts),
          date: Time.formatDateISO(ts)
        };
      } else {
        input[field.key] = { time: '', date: '' };
      }
    });
    return input;
  }

  function focusFieldError(error) {
    if (!error) return;
    var els = fieldEls[error.field];
    if (!els) return;
    var target = error.part === 'date' ? els.date : els.time;
    target.focus();
    if (typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ block: 'center', behavior: reducedMotion ? 'auto' : 'smooth' });
    }
  }

  function clearFieldErrors() {
    FIELDS.forEach(function (field) {
      var els = fieldEls[field.key];
      els.row.classList.remove('has-error');
      els.time.removeAttribute('aria-invalid');
      els.date.removeAttribute('aria-invalid');
    });
  }

  function showFieldError(error) {
    clearFieldErrors();
    dom.formError.textContent = error.message;
    dom.formError.hidden = false;
    var keys = error.fields && error.fields.length ? error.fields : [error.field];
    keys.forEach(function (key) {
      var els = fieldEls[key];
      if (!els) return;
      els.row.classList.add('has-error');
      var target = error.part === 'date' ? els.date : els.time;
      target.setAttribute('aria-invalid', 'true');
    });
  }

  function hideFieldError() {
    dom.formError.hidden = true;
    dom.formError.textContent = '';
    clearFieldErrors();
  }

  function overlapErrorFor(result) {
    if (!result || !result.ok) return null;
    var conflict = Calc.findOverlap(records, result.start, result.shutdown, editingId || null);
    if (!conflict) return null;
    var durations = Calc.durationsOf(conflict);
    var startText = recordTimeInfo(conflict, conflict.start).text;
    var endText = recordTimeInfo(conflict, conflict.shutdown).text;
    return {
      field: 'start',
      fields: ['start', 'shutdown'],
      part: 'time',
      kind: 'overlap',
      message:
        '时间重叠：与已有' +
        kindLabel(conflict) +
        '记录（' +
        Time.formatMonthDay(conflict.start) +
        ' ' +
        startText +
        ' → ' +
        endText +
        '，飞行 ' +
        Time.formatDurationLabel(durations.flightMinutes) +
        '）冲突。同一时间只能有一段飞行，请调整时间。'
    };
  }

  function rolloverDetailText(result) {
    var labels = [];
    var dateLabels = [];
    result.adjusted.forEach(function (item) {
      if (labels.indexOf(item.label) === -1) labels.push(item.label);
      var dateLabel = Time.formatMonthDayDot(item.at);
      if (dateLabels.indexOf(dateLabel) === -1) dateLabels.push(dateLabel);
    });
    return (
      '如为跨午夜飞行，可将「' +
      labels.join('、') +
      '」按次日（' +
      dateLabels.join('、') +
      '）处理；顺延后飞行时间为 ' +
      Time.formatHM(result.durations.flightMinutes).text +
      '。'
    );
  }

  function hideRolloverPrompt() {
    pendingRollover = null;
    if (dom.rolloverPrompt) dom.rolloverPrompt.hidden = true;
    if (dom.rolloverText) dom.rolloverText.textContent = '';
  }

  function showRolloverPrompt(result) {
    pendingRollover = result;
    if (!dom.rolloverPrompt) return;
    if (dom.rolloverText) dom.rolloverText.textContent = rolloverDetailText(result);
    dom.rolloverPrompt.hidden = !result;
  }

  function hideRollState() {
    dom.rollNote.hidden = true;
    dom.rollNote.textContent = '';
    FIELDS.forEach(function (field) {
      fieldEls[field.key].date.placeholder = '今天 · 自动';
    });
  }

  function applyRollState(result) {
    var adjustedByKey = {};
    result.adjusted.forEach(function (item) {
      adjustedByKey[item.key] = item;
    });

    FIELDS.forEach(function (field) {
      var item = adjustedByKey[field.key];
      fieldEls[field.key].date.placeholder = item
        ? (item.nextDay ? '次日 · 自动' : '顺延 · 自动')
        : '今天 · 自动';
    });

    if (!result.adjusted.length) {
      dom.rollNote.hidden = true;
      dom.rollNote.textContent = '';
      return;
    }

    var groups = {};
    var order = [];
    result.adjusted.forEach(function (item) {
      if (!groups[item.dateText]) {
        groups[item.dateText] = { labels: [], at: item.at };
        order.push(item.dateText);
      }
      groups[item.dateText].labels.push(item.label);
    });

    var parts = order.map(function (dateText) {
      var group = groups[dateText];
      return group.labels.join('、') + ' → ' + Time.formatMonthDay(group.at);
    });

    dom.rollNote.textContent = '日期已自动顺延：' + parts.join('；') + '。';
    dom.rollNote.hidden = false;
  }

  /* ---------- Form rendering & validation ---------- */

  function hasFieldValue(raw) {
    return Boolean(
      raw && ((raw.time && raw.time.trim()) || (raw.date && raw.date.trim()))
    );
  }

  function previewDurations() {
    var input = readForm();
    var times = {};
    FIELDS.forEach(function (field) {
      var parsed = Time.parseTime(input[field.key].time);
      times[field.key] = parsed ? parsed.minutes : null;
    });

    var flightMinutes = null;
    if (times.start != null && times.shutdown != null) {
      var flight = times.shutdown - times.start;
      if (flight < 0) flight += 1440;
      if (flight > 0) flightMinutes = flight;
    }

    var airMinutes = null;
    if (formType === 'real' && times.takeoff != null && times.landing != null) {
      var air = times.landing - times.takeoff;
      if (air < 0) air += 1440;
      if (air >= 0) airMinutes = air;
    }

    return {
      flightMinutes: flightMinutes,
      airMinutes: airMinutes,
      times: times,
      input: input
    };
  }

  function updateSaveButtonLabel() {
    if (!dom.saveBtnText) return;
    if (editingId) {
      dom.saveBtnText.textContent = '保存修改';
    } else {
      dom.saveBtnText.textContent = formType === 'sim' ? '保存模拟机记录' : '保存真机记录';
    }
  }

  function updateFormTypeUI() {
    var isSim = formType === 'sim';
    if (dom.formCard) dom.formCard.dataset.type = formType;
    if (dom.tabReal) {
      dom.tabReal.classList.toggle('is-active', !isSim);
      dom.tabReal.setAttribute('aria-selected', String(!isSim));
      dom.tabReal.setAttribute('tabindex', isSim ? '-1' : '0');
    }
    if (dom.tabSim) {
      dom.tabSim.classList.toggle('is-active', isSim);
      dom.tabSim.setAttribute('aria-selected', String(isSim));
      dom.tabSim.setAttribute('tabindex', isSim ? '0' : '-1');
    }
    if (dom.formHint) {
      dom.formHint.textContent = isSim
        ? '模拟机只记录开车与关车；时长全部计入飞行时间，不计空中时间。'
        : '只填开车与关车即可保存；起飞、落地为选填，但必须成对填写。';
    }
    if (dom.flightKind) dom.flightKind.textContent = isSim ? '模拟机' : '真机';
    updateSaveButtonLabel();
  }

  function updateComputedUI(result) {
    var isSim = formType === 'sim';
    var preview = previewDurations();
    var hasTakeoff = hasFieldValue(preview.input.takeoff);
    var hasLanding = hasFieldValue(preview.input.landing);
    var pairIncomplete = !isSim && hasTakeoff !== hasLanding;
    var airAvailable = isSim
      ? false
      : Boolean((result && result.ok && result.airRecorded) || (preview.times.takeoff != null && preview.times.landing != null));

    if (dom.airCard) dom.airCard.classList.toggle('is-unset', !airAvailable);

    if (dom.airFormula) {
      if (isSim) {
        dom.airFormula.textContent = '模拟机不计空中时间';
      } else if (pairIncomplete) {
        dom.airFormula.textContent = hasTakeoff ? '请补全落地时间' : '请补全起飞时间';
      } else if (airAvailable) {
        dom.airFormula.textContent = '落地 − 起飞';
      } else {
        dom.airFormula.textContent = '起飞与落地成对填写后计算';
      }
    }

    if (dom.computedNote) {
      if (isSim) {
        dom.computedNote.textContent = '模拟机时长全部计入飞行时间，不计空中时间。';
      } else if (pairIncomplete) {
        dom.computedNote.textContent = '起飞与落地需成对填写；补齐后才会计算空中时间。';
      } else if (airAvailable) {
        dom.computedNote.textContent = '真机记录：飞行时间与空中时间都将参与统计；空中时间作为辅助指标。';
      } else if (preview.flightMinutes != null) {
        dom.computedNote.textContent = '只填开车与关车即可保存为真机记录；本次未记录空中时间。';
      } else {
        dom.computedNote.textContent = '填写开车与关车后即可计算飞行时间。';
      }
    }
  }

  function resetFormToEmpty() {
    FIELDS.forEach(function (field) {
      var els = fieldEls[field.key];
      els.time.value = '';
      els.date.value = '';
      els.picker.value = '';
    });
    errorVisible = false;
    hideFieldError();
    hideRolloverPrompt();
    hideRollState();
    dom.airTime.textContent = '--:--';
    dom.flightTime.textContent = '--:--';
    if (dom.airCard) dom.airCard.classList.add('is-unset');
    if (dom.airFormula) dom.airFormula.textContent = '起飞与落地成对填写后计算';
    setComputedEmpty(true);
    updateFormTypeUI();
    updateComputedUI(null);
  }

  function refreshForm() {
    var now = nowMs();
    var raw = readForm();
    var result = Entry.parseEntryInput(raw, now, { mode: formType });
    var issue = result.ok ? overlapErrorFor(result) : result.error;
    var rollover = null;

    if (!result.ok) {
      // A strict ordering error can be resolved by an explicit overnight
      // confirmation. Only offer it when the rolled result is a sane single
      // crossing (<= 24h) and would not overlap another record.
      var attempt = Entry.parseEntryInput(raw, now, { mode: formType, allowRollover: true });
      if (attempt.ok && attempt.adjusted.length) {
        if (attempt.durations.flightMinutes > 1440) {
          issue = {
            field: result.error.field,
            part: result.error.part,
            message: result.error.message + ' 按次日顺延会超过 24 小时，请检查日期与时间。'
          };
        } else {
          var rolloverOverlap = overlapErrorFor(attempt);
          if (rolloverOverlap) {
            issue = {
              field: result.error.field,
              part: result.error.part,
              message: result.error.message + ' 按次日顺延会与已有记录重叠，请先调整时间。'
            };
          } else {
            rollover = attempt;
          }
        }
      }
    }

    updateFormTypeUI();
    var display = result.ok ? result : rollover;

    if (display) {
      dom.airTime.textContent = display.airRecorded
        ? Time.formatHM(display.durations.airMinutes).text
        : '--:--';
      dom.flightTime.textContent = Time.formatHM(display.durations.flightMinutes).text;
      setComputedEmpty(false);
      updateComputedUI(display);
      if (rollover && !result.ok) {
        dom.computedNote.textContent = errorVisible
          ? '按次日顺延后的时长预览；如确认是跨午夜飞行，请点击下方「按次日顺延并保存」。'
          : '检测到时间顺序跨到次日；保存时可确认按次日顺延。';
      }
    } else {
      var preview = previewDurations();
      dom.flightTime.textContent =
        preview.flightMinutes == null ? '--:--' : Time.formatHM(preview.flightMinutes).text;
      dom.airTime.textContent =
        preview.airMinutes == null ? '--:--' : Time.formatHM(preview.airMinutes).text;
      setComputedEmpty(preview.flightMinutes == null && preview.airMinutes == null);
      updateComputedUI(null);
    }

    var shownError = result.ok ? issue : errorVisible ? issue : null;
    if (shownError) {
      showFieldError(shownError);
    } else {
      hideFieldError();
    }
    if (result.ok && !issue) errorVisible = false;

    if (!result.ok && errorVisible && rollover) {
      showRolloverPrompt(rollover);
    } else {
      hideRolloverPrompt();
    }
  }

  function applyEditingUI(isEditing) {
    dom.formCard.classList.toggle('is-editing', isEditing);
    dom.editingTag.hidden = !isEditing;
    dom.formKicker.textContent = isEditing ? 'EDIT FLIGHT LOG' : 'NEW FLIGHT LOG';
    dom.formTitleText.textContent = isEditing ? '编辑飞行记录' : '新增飞行记录';
    updateSaveButtonLabel();
    dom.formSecondary.textContent = isEditing ? '取消编辑' : '清空';
    if (dom.formMark) dom.formMark.innerHTML = isEditing ? ICON_EDIT : ICON_PLUS;
  }

  function startEdit(id) {
    var record = null;
    for (var i = 0; i < records.length; i++) {
      if (records[i].id === id) {
        record = records[i];
        break;
      }
    }
    if (!record) return;

    editingId = id;
    errorVisible = false;
    formType = recordKind(record);
    updateFormTypeUI();
    writeForm(formInputFromRecord(record));
    applyEditingUI(true);
    refreshForm();

    dom.formCard.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
    var firstInput = fieldEls.start.time;
    try {
      firstInput.focus({ preventScroll: true });
    } catch (err) {
      firstInput.focus();
    }
  }

  function cancelEdit() {
    editingId = null;
    applyEditingUI(false);
    resetFormToEmpty();
  }

  function setFormType(type) {
    var next = type === 'sim' ? 'sim' : 'real';
    if (next === formType) return;
    formType = next;
    errorVisible = false;
    hideFieldError();
    updateFormTypeUI();
    refreshForm();
  }

  function commitEntryResult(result, rolled) {
    var now = nowMs();
    var prefix = rolled ? '已按次日顺延 · ' : '';
    var payload = Entry.toRecordPayload(result);
    var hasFuture = result.shutdown > now;

    try {
      if (editingId) {
        var idBeingEdited = editingId;
        var updated = store.update(idBeingEdited, payload);
        editingId = null;
        applyEditingUI(false);
        resetFormToEmpty();
        lastSaveAt = nowMs();
        if (updated) {
          showToast(
            demoMessage(
              prefix +
                (hasFuture
                  ? '已更新 · 含未来时段，到达后计入统计'
                  : '已更新记录')
            )
          );
        } else {
          showToast(demoMessage('记录已不存在，已退出编辑'));
        }
      } else {
        var created = store.add(payload);
        highlightId = created.id;
        renderRecords();
        dom.recordsList.scrollTop = 0;
        resetFormToEmpty();
        lastSaveAt = nowMs();
        showToast(
          demoMessage(
            prefix +
              (hasFuture
                ? '已保存 · 含未来时段，到达后计入统计'
                : '已保存 · 统计已更新')
          )
        );
      }
    } catch (err) {
      if (window.console) console.error(err);
      errorVisible = true;
      dom.formError.textContent = '保存失败，请检查时间后重试。';
      dom.formError.hidden = false;
    }
  }

  function saveEntry() {
    var now = nowMs();
    var input = readForm();
    var activeKeys = formType === 'sim' ? ['start', 'shutdown'] : ['start', 'takeoff', 'landing', 'shutdown'];
    var blank =
      activeKeys.every(function (key) {
        return !input[key].time.trim() && !input[key].date.trim();
      });
    // Swallow the second click of a double-click right after a successful save,
    // otherwise it would validate the freshly cleared form and show an error.
    if (blank && now - lastSaveAt < 500) return;

    var result = Entry.parseEntryInput(input, now, { mode: formType });

    if (!result.ok) {
      errorVisible = true;
      refreshForm();
      focusFieldError(result.error);
      return;
    }

    var overlap = overlapErrorFor(result);
    if (overlap) {
      errorVisible = true;
      refreshForm();
      focusFieldError(overlap);
      return;
    }

    errorVisible = false;
    commitEntryResult(result, false);
  }

  function applyRolloverAndSave() {
    var now = nowMs();
    var result = Entry.parseEntryInput(readForm(), now, {
      mode: formType,
      allowRollover: true
    });
    if (!result.ok) {
      errorVisible = true;
      refreshForm();
      focusFieldError(result.error);
      return;
    }
    var overlap = overlapErrorFor(result);
    if (overlap) {
      errorVisible = true;
      hideRolloverPrompt();
      showFieldError(overlap);
      focusFieldError(overlap);
      return;
    }
    commitEntryResult(result, result.adjusted.length > 0);
  }

  function dismissRollover() {
    errorVisible = false;
    hideRolloverPrompt();
    hideFieldError();
    refreshForm();
    focusFieldError({ field: 'start', part: 'time' });
  }

  function openDatePicker(key) {
    var els = fieldEls[key];
    if (!els) return;
    var parts = Time.parseDate(els.date.value, nowMs());
    if (parts) {
      els.picker.value = parts.year + '-' + Time.pad2(parts.month) + '-' + Time.pad2(parts.day);
    } else {
      els.picker.value = '';
    }

    if (typeof els.picker.showPicker === 'function') {
      try {
        els.picker.showPicker();
        return;
      } catch (err) {
        // Fall through to click / focus.
      }
    }
    try {
      els.picker.focus();
      els.picker.click();
    } catch (err) {
      els.date.focus();
    }
  }

  /* ---------- Live statistics ---------- */

  function segmentAria(record, segStart, segEnd, context) {
    var durations = Calc.durationsOf(record);
    var startInfo = recordTimeInfo(record, record.start);
    var endInfo = recordTimeInfo(record, record.shutdown);
    var clipped = segStart > record.start || segEnd < record.shutdown;
    var hasAir = recordHasAir(record);
    var isRow = context === 'week' || context === 'week-cal' || context === 'five';
    return (
      kindLabel(record) +
      '，' +
      Time.formatMonthDay(record.start) +
      ' ' +
      startInfo.text +
      ' 开车，' +
      endInfo.text +
      ' 关车，飞行 ' +
      Time.formatDurationLabel(durations.flightMinutes) +
      (hasAir ? '，空中 ' + Time.formatDurationLabel(durations.airMinutes) : '，未计空中时间') +
      (clipped ? '；' + (isRow ? '本行' : '窗口内') + '显示重叠部分' : '')
    );
  }

  function buildSegmentButton(record, segment, context, className, left, width) {
    var aria = segmentAria(record, segment.start, segment.end, context);
    var kind = recordKind(record);
    var plan =
      context === 'five' && record.shutdown > nowMs()
        ? ' is-plan'
        : '';
    return (
      '<button type="button" class="' +
      className +
      ' ' +
      kind +
      plan +
      ' seg-target" style="left:' +
      left.toFixed(4) +
      '%;width:' +
      width.toFixed(4) +
      '%" data-flight-id="' +
      escapeHtml(record.id) +
      '" data-seg-start="' +
      segment.start +
      '" data-seg-end="' +
      segment.end +
      '" data-context="' +
      context +
      '" aria-label="' +
      escapeHtml(aria) +
      '"></button>'
    );
  }

  function renderTimeline(window24) {
    var track = dom.timeline24;
    var span = window24.end - window24.start;

    if (!window24.segments.length) {
      track.innerHTML = '<span class="timeline-empty">过去 24 小时暂无飞行记录</span>';
      track.setAttribute('aria-label', '过去 24 小时暂无飞行记录');
      return;
    }

    var html = '';
    window24.segments.forEach(function (segment) {
      var record = findRecord(segment.id);
      if (!record) return;
      var left = ((segment.start - window24.start) / span) * 100;
      var width = ((segment.end - segment.start) / span) * 100;
      left = Math.max(0, Math.min(100, left));
      width = Math.max(0.5, Math.min(width, 100 - left));
      html += buildSegmentButton(record, segment, 'window', 'timeline-segment', left, width);
    });
    if (!html) {
      track.innerHTML = '<span class="timeline-empty">过去 24 小时暂无飞行记录</span>';
      track.setAttribute('aria-label', '过去 24 小时暂无飞行记录');
      return;
    }
    track.innerHTML = html;
    track.setAttribute(
      'aria-label',
      '最近 24 小时飞行时段（橙色为真机，蓝色为模拟机）：' +
        window24.count +
        ' 次飞行，共 ' +
        Time.formatDurationLabel(window24.flightMinutes) +
        '。悬停或聚焦色段查看开车与关车时间。'
    );
  }

  function renderWeekRows(week, nowRef) {
    if (!dom.weekRows) return;
    var calendar = week.mode === 'calendar';
    var html = '';

    week.buckets.forEach(function (bucket, index) {
      var span = bucket.end - bucket.start;
      var segHtml = '';
      var isToday = calendar && Boolean(bucket.isToday);

      bucket.segments.forEach(function (segment) {
        var record = findRecord(segment.id);
        if (!record) return;
        var left = ((segment.start - bucket.start) / span) * 100;
        var width = ((segment.end - segment.start) / span) * 100;
        left = Math.max(0, Math.min(100, left));
        width = Math.max(0.6, Math.min(width, 100 - left));
        segHtml += buildSegmentButton(
          record,
          segment,
          calendar ? 'week-cal' : 'week',
          'week-seg',
          left,
          width
        );
      });

      var nowLine = '';
      if (isToday && nowRef > bucket.start && nowRef < bucket.end) {
        nowLine =
          '<i class="week-now" style="left:' +
          (((nowRef - bucket.start) / span) * 100).toFixed(3) +
          '%" aria-hidden="true"></i>';
      }

      var startDate = Time.formatMonthDayDot(bucket.start);
      var labelHtml;
      var subLabel;
      if (calendar) {
        labelHtml = startDate + ' ' + Time.weekdayCN(bucket.start);
        subLabel = isToday ? '自然日 · 今天' : '自然日';
      } else {
        labelHtml = startDate + ' <em>→</em> ' + Time.formatMonthDayDot(bucket.end);
        subLabel = '连续 24h';
      }

      var total = bucket.flightMinutes > 0 ? Time.formatHM(bucket.flightMinutes).text : '—';
      var split =
        bucket.flightMinutes > 0
          ? '<div class="week-row-split">' +
            '<span class="ft real' +
            (bucket.realMinutes > 0 ? '' : ' is-zero') +
            '">真 ' +
            Time.formatHM(bucket.realMinutes).text +
            '</span>' +
            '<span class="ft sim' +
            (bucket.simMinutes > 0 ? '' : ' is-zero') +
            '">模 ' +
            Time.formatHM(bucket.simMinutes).text +
            '</span>' +
            '</div>'
          : '<div class="week-row-split" aria-hidden="true"></div>';
      var rangeText = calendar
        ? Time.formatMonthDay(bucket.start) +
          ' ' +
          Time.weekdayCN(bucket.start) +
          (isToday ? '（今天，只显示已发生部分）' : ' 自然日')
        : Time.formatStamp(bucket.start, nowRef) + ' 至 ' + Time.formatStamp(bucket.end, nowRef);
      var trackAria =
        rangeText +
        (bucket.flightMinutes > 0
          ? '，' +
            bucket.count +
            ' 次飞行，真机 ' +
            Time.formatDurationLabel(bucket.realMinutes) +
            '，模拟机 ' +
            Time.formatDurationLabel(bucket.simMinutes) +
            '，共 ' +
            Time.formatDurationLabel(bucket.flightMinutes)
          : '，无飞行');

      html +=
        '<div class="week-row' +
        (calendar ? ' is-calendar' : '') +
        (isToday ? ' is-today' : '') +
        '" data-bucket="' +
        index +
        '" style="--i:' +
        index +
        '">' +
        '<div class="week-row-label"><span class="week-row-dates">' +
        labelHtml +
        '</span><span class="week-row-sub">' +
        subLabel +
        '</span></div>' +
        '<div class="week-row-track" role="group" aria-label="' +
        escapeHtml(trackAria) +
        '">' +
        segHtml +
        nowLine +
        '</div>' +
        '<div class="week-row-total' +
        (bucket.flightMinutes > 0 ? '' : ' is-empty') +
        '">' +
        total +
        '</div>' +
        split +
        '</div>';
    });

    dom.weekRows.innerHTML = html;
  }

  function renderBars(week, nowRef) {
    var calendar = week.mode === 'calendar';
    var max = 0;
    week.buckets.forEach(function (bucket) {
      if (bucket.flightMinutes > max) max = bucket.flightMinutes;
    });

    var html = week.buckets
      .map(function (bucket, index) {
        var empty = bucket.flightMinutes <= 0;
        var when = calendar
          ? Time.formatMonthDay(bucket.start) +
            ' ' +
            Time.weekdayCN(bucket.start) +
            (bucket.isToday ? '（今天，只显示已发生部分）' : '')
          : Time.formatStamp(bucket.start, nowRef) + ' → ' + Time.formatStamp(bucket.end, nowRef);
        var title =
          when +
          '：' +
          (empty
            ? '无飞行'
            : '真机 ' +
              Time.formatHM(bucket.realMinutes).text +
              ' · 模拟机 ' +
              Time.formatHM(bucket.simMinutes).text +
              ' · 共 ' +
              Time.formatDurationLabel(bucket.flightMinutes));
        if (empty) {
          return '<span class="v2-bar is-zero" title="' + escapeHtml(title) + '"></span>';
        }
        var height = Math.max(5, (bucket.flightMinutes / max) * 42);
        var realHeight =
          bucket.realMinutes > 0
            ? Math.max(3, height * (bucket.realMinutes / bucket.flightMinutes) - (bucket.simMinutes > 0 ? 1.5 : 0))
            : 0;
        var simHeight =
          bucket.simMinutes > 0 ? Math.max(3, height * (bucket.simMinutes / bucket.flightMinutes)) : 0;
        return (
          '<span class="v2-bar' +
          (index === 6 ? ' is-current' : '') +
          '" title="' +
          escapeHtml(title) +
          '">' +
          (realHeight > 0
            ? '<i class="b-seg b-real" style="height:' + realHeight.toFixed(1) + 'px"></i>'
            : '') +
          (simHeight > 0
            ? '<i class="b-seg b-sim" style="height:' + simHeight.toFixed(1) + 'px"></i>'
            : '') +
          '</span>'
        );
      })
      .join('');
    dom.bars168.innerHTML = html;

    var summary = week.buckets
      .map(function (bucket, index) {
        return (
          (calendar
            ? Time.formatMonthDay(bucket.start) + ' '
            : '第 ' + (index + 1) + ' 个 24 小时') +
          '：真机 ' +
          Time.formatHM(bucket.realMinutes).text +
          '，模拟机 ' +
          Time.formatHM(bucket.simMinutes).text +
          '，共 ' +
          Time.formatDurationLabel(bucket.flightMinutes)
        );
      })
      .join('；');
    dom.bars168.setAttribute(
      'aria-label',
      (calendar ? '最近 7 个日历日，每日飞行时间分布。' : '最近 168 小时，每 24 小时飞行时间分布。') + summary
    );
  }

  function renderMonthStrip(stats) {
    var html = '';
    var flightDays = 0;
    stats.monthDays.forEach(function (day) {
      var classes = 'month-cell';
      if (day.flightMinutes > 0) classes += ' has-flight';
      if (day.isToday) classes += ' is-today';
      if (day.isFuture) classes += ' is-future';

      var label = Time.formatMonthDay(day.start);
      var inner = '';
      if (day.flightMinutes > 0) {
        flightDays += 1;
        label +=
          ' · 真机 ' +
          Time.formatHM(day.realMinutes).text +
          ' · 模拟机 ' +
          Time.formatHM(day.simMinutes).text +
          ' · 共 ' +
          Time.formatDurationLabel(day.flightMinutes);
        if (day.realMinutes > 0) {
          inner += '<span class="m-seg m-real" style="flex:' + Math.round(day.realMinutes) + '"></span>';
        }
        if (day.simMinutes > 0) {
          inner += '<span class="m-seg m-sim" style="flex:' + Math.round(day.simMinutes) + '"></span>';
        }
      } else if (day.isFuture) {
        label += ' · 未到';
      } else {
        label += ' · 无飞行';
      }
      html += '<span class="' + classes + '" title="' + escapeHtml(label) + '">' + inner + '</span>';
    });
    dom.monthStrip.innerHTML = html;
    dom.monthStrip.setAttribute(
      'aria-label',
      Time.formatMonthLabel(stats.now) +
        '每日飞行记录：' +
        flightDays +
        ' 天有飞行，真机 ' +
        Time.formatHM(stats.month.realMinutes).text +
        '，模拟机 ' +
        Time.formatHM(stats.month.simMinutes).text +
        '，共 ' +
        Time.formatDurationLabel(stats.month.flightMinutes)
    );
  }

  /* ---------- Month detail: day models, hover tooltip, day view ---------- */

  function emptyDayStat() {
    return { flightMinutes: 0, realMinutes: 0, simMinutes: 0, airMinutes: 0, count: 0 };
  }

  function overlapMinutes(record, start, end) {
    if (!record || !Number.isFinite(record.start) || !Number.isFinite(record.shutdown)) return 0;
    return Math.round(Math.max(0, Math.min(record.shutdown, end) - Math.max(record.start, start)) / 60000);
  }

  function airOverlapMinutes(record, start, end) {
    if (!record || recordKind(record) !== 'real' || !recordHasAir(record)) return 0;
    return Math.round(Math.max(0, Math.min(record.landing, end) - Math.max(record.takeoff, start)) / 60000);
  }

  function buildMonthDayModels(stats) {
    var models = {};
    var now = stats.now;
    stats.monthDays.forEach(function (day) {
      var key = Time.formatDateISO(day.start);
      var entries = [];
      records.forEach(function (record) {
        if (!record || !Number.isFinite(record.start) || !Number.isFinite(record.shutdown)) return;
        if (record.start >= day.end || record.shutdown <= day.start) return;
        var kind = recordKind(record);
        var isPlan = day.isFuture || record.start > now;
        var isInProgress = !day.isFuture && record.start <= now && record.shutdown > now;
        var isPrevDayTail = Time.startOfDay(record.start) < day.start;
        var actualMinutes = day.isFuture ? 0 : overlapMinutes(record, day.start, Math.min(day.end, now));
        var actualAirMinutes = day.isFuture ? 0 : airOverlapMinutes(record, day.start, Math.min(day.end, now));
        if (actualMinutes > 0 || isPlan) {
          entries.push({
            record: record,
            kind: kind,
            isPlan: isPlan,
            isInProgress: isInProgress,
            isPrevDayTail: isPrevDayTail,
            actualMinutes: actualMinutes,
            actualAirMinutes: actualAirMinutes,
            durations: Calc.durationsOf(record)
          });
        }
      });
      entries.sort(function (a, b) {
        return a.record.start - b.record.start;
      });
      var planRecords = entries
        .filter(function (entry) {
          return entry.isPlan;
        })
        .map(function (entry) {
          return entry.record;
        });
      var planStats = planRecords.length
        ? Calc.windowStats(planRecords, day.isFuture ? day.start : Math.max(day.start, now), day.end)
        : emptyDayStat();
      models[key] = {
        key: key,
        now: now,
        day: day,
        entries: entries,
        actual: {
          flightMinutes: day.flightMinutes,
          realMinutes: day.realMinutes,
          simMinutes: day.simMinutes,
          airMinutes: day.airMinutes,
          count: day.count
        },
        plan: {
          flightMinutes: planStats.flightMinutes,
          realMinutes: planStats.realMinutes,
          simMinutes: planStats.simMinutes,
          airMinutes: planStats.airMinutes,
          count: planStats.count
        },
        hasPrevTail: entries.some(function (entry) {
          return entry.isPrevDayTail && !entry.isPlan;
        }),
        hasInProgress: entries.some(function (entry) {
          return entry.isInProgress;
        })
      };
    });
    return models;
  }

  function dayHasData(stat) {
    return Boolean(stat && (stat.count > 0 || stat.flightMinutes > 0));
  }

  function daySummaryLabel(day) {
    return Time.formatMonthDay(day.start) + ' · ' + Time.weekdayCN(day.start);
  }

  function dayBadgeLabel(day) {
    if (day.isToday) return '今天';
    if (day.isFuture) return '未来';
    return '明细';
  }

  function dayTipSplitHtml(stat) {
    return (
      '<div class="day-tip-split">' +
      '<span class="day-tip-part real"><i aria-hidden="true"></i>真机 <b>' +
      Time.formatHM(stat.realMinutes).text +
      '</b></span>' +
      '<span class="day-tip-part sim"><i aria-hidden="true"></i>模拟机 <b>' +
      Time.formatHM(stat.simMinutes).text +
      '</b></span>' +
      '</div>'
    );
  }

  function buildMonthDayTipHtml(model) {
    var day = model.day;
    var actual = model.actual;
    var plan = model.plan;
    var hasActual = dayHasData(actual);
    var hasPlan = dayHasData(plan);
    var badge = dayBadgeLabel(day);
    var badgeClass = day.isToday ? ' is-today' : day.isFuture ? ' is-future' : '';
    var html =
      '<div class="day-tip-head"><span class="day-tip-date">' +
      escapeHtml(daySummaryLabel(day)) +
      '</span><span class="day-tip-badge' +
      badgeClass +
      '">' +
      escapeHtml(badge) +
      '</span></div>';

    if (!hasActual && !hasPlan) {
      html +=
        '<div class="day-tip-empty"><b>' +
        (day.isFuture ? '未来日期' : '无飞行记录') +
        '</b><span>' +
        (day.isFuture ? '暂未安排飞行计划' : '这一天没有飞行记录') +
        '</span></div>';
    } else if (hasActual) {
      html +=
        '<div class="day-tip-total"><em>' +
        (day.isToday ? '今天已飞' : '当天飞行') +
        '</em><b>' +
        Time.formatHM(actual.flightMinutes).text +
        '</b></div>' +
        dayTipSplitHtml(actual) +
        '<div class="day-tip-meta">' +
        actual.count +
        ' 次飞行 · 空中 ' +
        Time.formatHM(actual.airMinutes).text +
        '</div>';
    } else {
      html +=
        '<div class="day-tip-total"><em>' +
        (day.isFuture ? '未来计划' : '稍后计划') +
        '</em><b>' +
        Time.formatHM(plan.flightMinutes).text +
        '</b></div>' +
        dayTipSplitHtml(plan) +
        '<div class="day-tip-meta">' +
        plan.count +
        ' 条计划 · 空中 ' +
        Time.formatHM(plan.airMinutes).text +
        '</div>';
    }

    var notes = [];
    if (hasActual && hasPlan) {
      notes.push('另有 ' + plan.count + ' 条未来计划 · ' + Time.formatHM(plan.flightMinutes).text + '（未计入本月）');
    } else if (hasPlan && !day.isFuture) {
      notes.push('尚未发生，不计入本月');
    } else if (hasPlan && day.isFuture) {
      notes.push('未来计划，不计入本月');
    }
    if (model.hasPrevTail) notes.push('含前一日跨午夜尾段');
    if (model.hasInProgress) notes.push('含进行中记录');
    if (notes.length) {
      html +=
        '<div class="day-tip-note">' +
        notes
          .map(function (note) {
            return '<span>' + escapeHtml(note) + '</span>';
          })
          .join('') +
        '</div>';
    }

    html += '<div class="day-tip-hint"><span>点击查看当天记录</span><span aria-hidden="true">→</span></div>';
    return html;
  }

  function positionMonthDayTip(cell) {
    var tip = dom.monthDayTip;
    if (!tip || !cell) return;
    var rect = cell.getBoundingClientRect();
    var tw = tip.offsetWidth || 230;
    var th = tip.offsetHeight || 150;
    var gap = 10;
    var margin = 10;
    var center = rect.left + rect.width / 2;
    var left = Math.max(margin, Math.min(window.innerWidth - tw - margin, center - tw / 2));
    var spaceAbove = rect.top - margin;
    var spaceBelow = window.innerHeight - rect.bottom - margin;
    var below = spaceAbove < th + gap && spaceBelow > spaceAbove;
    var top = below ? rect.bottom + gap : rect.top - th - gap;
    top = Math.max(margin, Math.min(window.innerHeight - th - margin, top));
    tip.style.left = Math.round(left) + 'px';
    tip.style.top = Math.round(top) + 'px';
    tip.classList.toggle('is-below', below);
    tip.style.setProperty('--tip-arrow', Math.max(16, Math.min(tw - 16, center - left)).toFixed(1) + 'px');
  }

  function hideMonthDayTip() {
    if (monthDayTipHideTimer) {
      clearTimeout(monthDayTipHideTimer);
      monthDayTipHideTimer = null;
    }
    monthDayTipKey = null;
    if (dom.monthDayTip) {
      dom.monthDayTip.classList.remove('is-visible');
      dom.monthDayTip.setAttribute('aria-hidden', 'true');
    }
  }

  function scheduleHideMonthDayTip() {
    if (monthDayTipHideTimer) clearTimeout(monthDayTipHideTimer);
    monthDayTipHideTimer = setTimeout(function () {
      monthDayTipHideTimer = null;
      hideMonthDayTip();
    }, 90);
  }

  function showMonthDayTip(cell) {
    if (!cell || !dom.monthDayTip || monthDayViewDate) return;
    var key = cell.getAttribute('data-date');
    var model = key ? monthDayModels[key] : null;
    if (!model) return;
    if (monthDayTipHideTimer) {
      clearTimeout(monthDayTipHideTimer);
      monthDayTipHideTimer = null;
    }
    monthDayTipKey = key;
    dom.monthDayTip.innerHTML = buildMonthDayTipHtml(model);
    dom.monthDayTip.setAttribute('aria-hidden', 'false');
    positionMonthDayTip(cell);
    dom.monthDayTip.classList.add('is-visible');
  }

  function eventTimeHtml(record, ts, dayStart, label) {
    var info = recordTimeInfo(record, ts);
    var prefix = Time.startOfDay(ts) < dayStart ? Time.formatMonthDayDot(ts) + ' ' : '';
    return (
      '<span class="df-node"><em>' +
      label +
      '</em><b>' +
      escapeHtml(prefix + (info.dayLabel ? info.dayLabel + ' ' : '') + info.clock) +
      '</b></span>'
    );
  }

  function dayFlightEventsHtml(entry, dayStart) {
    var record = entry.record;
    var nodes = [eventTimeHtml(record, record.start, dayStart, '开车')];
    if (recordKind(record) === 'real' && recordHasAir(record)) {
      nodes.push(eventTimeHtml(record, record.takeoff, dayStart, '起飞'));
      nodes.push(eventTimeHtml(record, record.landing, dayStart, '落地'));
    }
    nodes.push(eventTimeHtml(record, record.shutdown, dayStart, '关车'));
    return (
      '<div class="df-times">' +
      nodes
        .map(function (node) {
          return node;
        })
        .join('<span class="df-arrow" aria-hidden="true">→</span>') +
      '</div>'
    );
  }

  function dayFlightCardHtml(entry, index, model) {
    var record = entry.record;
    var full = entry.durations;
    var clipped =
      !entry.isPlan && !entry.isInProgress && entry.actualMinutes < full.flightMinutes && entry.actualMinutes > 0;
    var totalMinutes = entry.isPlan ? full.flightMinutes : entry.isInProgress || clipped ? entry.actualMinutes : full.flightMinutes;
    var totalLabel = entry.isPlan ? '计划' : entry.isInProgress ? '已飞' : clipped ? '本日计入' : '飞行';
    var classes = 'day-flight-card is-' + entry.kind;
    if (entry.isPlan) classes += ' is-plan';
    if (entry.isInProgress) classes += ' is-progress';
    if (entry.isPrevDayTail || clipped) classes += ' is-tail';

    var tags = '';
    var isCrossMidnight = entry.isPrevDayTail || record.start < model.day.start || record.shutdown > model.day.end;
    if (entry.isPlan) tags += '<span class="df-tag is-plan">未来计划</span>';
    if (entry.isInProgress) tags += '<span class="df-tag is-live">进行中</span>';
    if (isCrossMidnight) tags += '<span class="df-tag is-tail">跨午夜</span>';

    var airMinutes = entry.isPlan ? full.airMinutes : entry.isInProgress || clipped ? entry.actualAirMinutes : full.airMinutes;
    var meta = '';
    if (entry.kind === 'real' && recordHasAir(record)) {
      meta += '<span>空中 <b>' + Time.formatHM(airMinutes).text + '</b></span>';
    } else if (entry.kind === 'sim') {
      meta += '<span>模拟机 · 不计空中</span>';
    } else {
      meta += '<span>仅开关车 · 未记录空中</span>';
    }
    if (clipped) {
      meta += '<i aria-hidden="true"></i><span>整段 ' + Time.formatHM(full.flightMinutes).text + '</span>';
    } else if (entry.isInProgress) {
      meta += '<i aria-hidden="true"></i><span>整段 ' + Time.formatHM(full.flightMinutes).text + '</span>';
    }

    var note = '';
    if (clipped && entry.actualMinutes > 0) {
      var from = Math.max(record.start, model.day.start);
      var to = Math.min(record.shutdown, Math.min(model.day.end, model.now));
      note =
        '<div class="df-note"><span>本日计入 ' +
        escapeHtml(Time.formatClock(from)) +
        '–' +
        escapeHtml(Time.formatClock(to)) +
        ' · ' +
        Time.formatHM(entry.actualMinutes).text +
        '（' +
        (entry.isPrevDayTail ? '跨午夜尾段' : '跨午夜前段') +
        '）</span></div>';
    } else if (entry.isInProgress) {
      note =
        '<div class="df-note"><span>进行中 · 截至 ' +
        escapeHtml(Time.formatClock(model.now)) +
        ' 已飞 ' +
        Time.formatHM(entry.actualMinutes).text +
        '，关车后计入完整时段</span></div>';
    } else if (entry.isPlan) {
      note = '<div class="df-note"><span>计划记录 · 到达后计入实时 / 本月统计</span></div>';
    }

    return (
      '<article class="' +
      classes +
      '">' +
      '<div class="df-head"><span class="df-index">' +
      (index + 1 < 10 ? '0' : '') +
      (index + 1) +
      '</span><span class="record-type ' +
      entry.kind +
      '">' +
      kindLabel(record) +
      '</span>' +
      tags +
      '<span class="df-total"><em>' +
      totalLabel +
      '</em><b>' +
      Time.formatHM(totalMinutes).text +
      '</b></span></div>' +
      dayFlightEventsHtml(entry, model.day.start) +
      '<div class="df-meta">' +
      meta +
      '</div>' +
      note +
      '</article>'
    );
  }

  function renderMonthDayView(model) {
    if (!dom.monthDayView || !model) return;
    var day = model.day;
    var actual = model.actual;
    var plan = model.plan;
    var hasActual = dayHasData(actual);
    var hasPlan = dayHasData(plan);
    var summaryStat = hasActual ? actual : plan;
    var summaryLabel = hasActual ? (day.isToday ? '今天已飞' : '当天飞行') : '计划飞行';
    var html =
      '<div class="month-day-view-inner">' +
      '<div class="month-day-head">' +
      '<button class="month-day-back" type="button" id="monthDayBack" data-month-day-back aria-label="返回本月逐日飞行日历"><span aria-hidden="true">←</span> 返回月历</button>' +
      '<div class="month-day-heading"><p class="kicker">DAY DETAIL</p><h3 id="monthDayTitle">' +
      escapeHtml(daySummaryLabel(day)) +
      '</h3></div>' +
      '<span class="week-detail-badge' +
      (day.isToday ? ' is-today' : day.isFuture ? ' is-future' : '') +
      '">' +
      escapeHtml(dayBadgeLabel(day)) +
      '</span>' +
      '</div>';

    if (hasActual || hasPlan) {
      html +=
        '<div class="month-day-summary' +
        (hasActual ? '' : ' is-plan-only') +
        '"><div class="mds-card mds-total"><span>' +
        summaryLabel +
        '</span><b>' +
        Time.formatHM(summaryStat.flightMinutes).text +
        '</b></div><div class="mds-card mds-real"><span><i aria-hidden="true"></i>真机</span><b>' +
        Time.formatHM(summaryStat.realMinutes).text +
        '</b></div><div class="mds-card mds-sim"><span><i aria-hidden="true"></i>模拟机</span><b>' +
        Time.formatHM(summaryStat.simMinutes).text +
        '</b></div></div>' +
        '<div class="month-day-meta"><span>' +
        summaryStat.count +
        (hasActual ? ' 次飞行' : ' 条计划') +
        '</span><i aria-hidden="true"></i><span>空中 ' +
        Time.formatHM(summaryStat.airMinutes).text +
        '</span>' +
        (model.hasPrevTail && hasActual ? '<i aria-hidden="true"></i><span>含前一日跨午夜尾段</span>' : '') +
        (model.hasInProgress ? '<i aria-hidden="true"></i><span>含进行中记录</span>' : '') +
        '</div>';
      if (hasActual && hasPlan) {
        html +=
          '<div class="month-day-plan-note"><span aria-hidden="true">＋</span>另有 ' +
          plan.count +
          ' 条未来计划 · ' +
          Time.formatHM(plan.flightMinutes).text +
          '（未计入本月）</div>';
      } else if (!hasActual && hasPlan) {
        html += '<div class="month-day-plan-note"><span aria-hidden="true">＋</span>计划未计入本月统计，到达后自动计入</div>';
      }
    }

    if (!model.entries.length) {
      html +=
        '<div class="month-day-empty"><span class="month-day-empty-icon" aria-hidden="true">' +
        '<svg viewBox="0 0 24 24" fill="none"><path d="M4 8.5h16M7 8.5V6.8c0-.7.5-1.3 1.2-1.3h7.6c.7 0 1.2.6 1.2 1.3v1.7M6.5 8.5l.8 9.2c.1.8.7 1.3 1.5 1.3h6.4c.8 0 1.4-.5 1.5-1.3l.8-9.2M9.5 12v4.2M14.5 12v4.2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
        '</span><b>' +
        (day.isFuture ? '未来日期，暂无飞行计划' : day.isToday ? '今天还没有飞行记录' : '当天没有飞行记录') +
        '</b><span>' +
        (day.isFuture ? '到达这一天后，实时与本月统计会自动计入。' : '换一天看看，或返回月历继续浏览。') +
        '</span></div>';
    } else {
      html +=
        '<div class="month-day-section"><span>当天飞行记录</span><span>' +
        model.entries.length +
        ' 条' +
        (hasPlan ? ' · 含计划' : '') +
        '</span></div>' +
        '<div class="day-flight-list">' +
        model.entries
          .map(function (entry, index) {
            return dayFlightCardHtml(entry, index, model);
          })
          .join('') +
        '</div>';
    }

    html += '</div>';
    dom.monthDayView.innerHTML = html;
  }

  function syncMonthDayView() {
    var inDay = Boolean(monthDayViewDate && monthDayModels[monthDayViewDate]);
    if (dom.monthDetail) dom.monthDetail.classList.toggle('is-day-view', inDay);
    if (dom.monthDetail) dom.monthDetail.setAttribute('aria-labelledby', inDay ? 'monthDayTitle' : 'monthDetailTitle');
    if (dom.monthCalView) dom.monthCalView.hidden = inDay;
    if (dom.monthDayView) dom.monthDayView.hidden = !inDay;
  }

  function openMonthDay(key) {
    if (!key || !monthDayModels[key]) return;
    monthDayViewDate = key;
    renderMonthDayView(monthDayModels[key]);
    syncMonthDayView();
    hideMonthDayTip();
    var back = dom.monthDayView && dom.monthDayView.querySelector('[data-month-day-back]');
    if (back) {
      try {
        back.focus({ preventScroll: true });
      } catch (err) {
        back.focus();
      }
    }
  }

  function closeMonthDayView() {
    var lastKey = monthDayViewDate;
    monthDayViewDate = null;
    syncMonthDayView();
    hideMonthDayTip();
    if (lastKey && dom.monthDetailGrid) {
      var cell = dom.monthDetailGrid.querySelector('.month-cal-cell[data-date="' + lastKey + '"]');
      if (cell) {
        try {
          cell.focus({ preventScroll: true });
        } catch (err) {
          cell.focus();
        }
      }
    }
  }

  function bindMonthDayInteractions() {
    if (dom.monthDetailGrid) {
      dom.monthDetailGrid.addEventListener('pointerover', function (event) {
        if (event.pointerType === 'touch' || isCoarsePointer()) return;
        var cell = event.target.closest ? event.target.closest('.month-cal-cell[data-date]') : null;
        if (cell) showMonthDayTip(cell);
      });
      dom.monthDetailGrid.addEventListener('pointerout', function (event) {
        if (event.pointerType === 'touch' || isCoarsePointer()) return;
        var cell = event.target.closest ? event.target.closest('.month-cal-cell[data-date]') : null;
        if (cell) scheduleHideMonthDayTip();
      });
      dom.monthDetailGrid.addEventListener('focusin', function (event) {
        if (isFocusVisible(event.target)) {
          var cell = event.target.closest ? event.target.closest('.month-cal-cell[data-date]') : null;
          if (cell) showMonthDayTip(cell);
        }
      });
      dom.monthDetailGrid.addEventListener('focusout', function (event) {
        if (event.target.closest && event.target.closest('.month-cal-cell[data-date]')) scheduleHideMonthDayTip();
      });
      dom.monthDetailGrid.addEventListener('click', function (event) {
        var cell = event.target.closest ? event.target.closest('.month-cal-cell[data-date]') : null;
        if (cell) openMonthDay(cell.getAttribute('data-date'));
      });
    }
    if (dom.monthDayView) {
      dom.monthDayView.addEventListener('click', function (event) {
        if (event.target.closest && event.target.closest('[data-month-day-back]')) closeMonthDayView();
      });
    }
  }

  function renderMonthDetail(stats) {
    if (!dom.monthDetailGrid || !stats.monthDays.length) return;
    monthDayModels = buildMonthDayModels(stats);
    var days = stats.monthDays;
    var first = new Date(days[0].start);
    var offset = (first.getDay() + 6) % 7;
    var weekdays = ['一', '二', '三', '四', '五', '六', '日'];
    var html =
      '<div class="month-cal-weekdays" aria-hidden="true">' +
      weekdays
        .map(function (day) {
          return '<span>' + day + '</span>';
        })
        .join('') +
      '</div><div class="month-cal-grid">';

    for (var i = 0; i < offset; i++) {
      html += '<span class="month-cal-cell is-out" aria-hidden="true"></span>';
    }

    days.forEach(function (day) {
      var key = Time.formatDateISO(day.start);
      var model = monthDayModels[key];
      var classes = 'month-cal-cell';
      if (day.isToday) classes += ' is-today';
      if (day.isFuture) classes += ' is-future';
      if (day.flightMinutes > 0) {
        if (day.realMinutes > 0 && day.simMinutes > 0) classes += ' is-mixed';
        else if (day.realMinutes > 0) classes += ' is-real';
        else classes += ' is-sim';
      }

      var label = Time.formatMonthDay(day.start) + ' ' + Time.weekdayCN(day.start);
      if (day.isToday) label += '（今天）';
      if (model && dayHasData(model.actual)) {
        label +=
          '：真机 ' +
          Time.formatHM(day.realMinutes).text +
          '，模拟机 ' +
          Time.formatHM(day.simMinutes).text +
          '，共 ' +
          Time.formatDurationLabel(day.flightMinutes);
      } else if (model && dayHasData(model.plan)) {
        label +=
          '：未来计划 ' +
          model.plan.count +
          ' 条，共 ' +
          Time.formatDurationLabel(model.plan.flightMinutes);
      } else if (day.isFuture) {
        label += '：未到，暂无计划';
      } else {
        label += '：无飞行';
      }
      if (model && dayHasData(model.actual) && dayHasData(model.plan)) {
        label += '；另有 ' + model.plan.count + ' 条未来计划';
      }
      label += '。点击查看当天记录';

      html +=
        '<button type="button" class="' +
        classes +
        '" data-date="' +
        key +
        '" aria-label="' +
        escapeHtml(label) +
        '"><span class="mc-day">' +
        day.day +
        '</span>' +
        (day.flightMinutes > 0 ? '<span class="mc-bar" aria-hidden="true"></span>' : '') +
        '</button>';
    });

    var tail = (7 - ((offset + days.length) % 7)) % 7;
    for (var t = 0; t < tail; t++) {
      html += '<span class="month-cal-cell is-out" aria-hidden="true"></span>';
    }
    html += '</div>';
    dom.monthDetailGrid.innerHTML = html;

    if (!monthDayViewDate || !monthDayModels[monthDayViewDate]) {
      monthDayViewDate = null;
    } else {
      renderMonthDayView(monthDayModels[monthDayViewDate]);
    }
    syncMonthDayView();
  }

  /* ---------- Segment tooltip + 168h hover detail ---------- */

  function closestSegment(target) {
    return target && target.closest ? target.closest('.seg-target') : null;
  }

  function clearTipTimer() {
    if (tipHideTimer) {
      clearTimeout(tipHideTimer);
      tipHideTimer = null;
    }
  }

  function hideChartTip() {
    clearTipTimer();
    activeTipSeg = null;
    tipPinned = null;
    if (dom.chartTip) {
      dom.chartTip.classList.remove('is-visible');
      dom.chartTip.setAttribute('aria-hidden', 'true');
    }
  }

  function shouldKeepChartTip(seg) {
    if (tipPinned === seg) return true;
    var hovered = false;
    var focusVisible = false;
    try {
      hovered = seg.matches(':hover');
    } catch (err) {
      hovered = false;
    }
    try {
      focusVisible = seg.matches(':focus-visible');
    } catch (err) {
      focusVisible = false;
    }
    return hovered || (document.activeElement === seg && focusVisible);
  }

  function scheduleHideChartTip(seg) {
    clearTipTimer();
    tipHideTimer = setTimeout(function () {
      tipHideTimer = null;
      if (activeTipSeg !== seg) return;
      if (!seg.isConnected || !shouldKeepChartTip(seg)) hideChartTip();
    }, 90);
  }

  function buildChartTipData(seg) {
    var record = findRecord(seg.getAttribute('data-flight-id'));
    if (!record) return null;
    var segStart = Number(seg.getAttribute('data-seg-start'));
    var segEnd = Number(seg.getAttribute('data-seg-end'));
    var context = seg.getAttribute('data-context') || 'week';
    var durations = Calc.durationsOf(record);
    var hasAir = recordHasAir(record);
    var kind = recordKind(record);
    var startInfo = recordTimeInfo(record, record.start);
    var endInfo = recordTimeInfo(record, record.shutdown);
    var clipped = segStart > record.start || segEnd < record.shutdown;
    var clipHtml = '';
    var planHtml = '';
    var rowContext = context === 'week' || context === 'week-cal' || context === 'five';
    var kicker =
      context === 'week'
        ? '7 × 24H'
        : context === 'week-cal'
          ? '7 CALENDAR DAYS'
          : context === 'five'
            ? isAny168()
              ? '168H VIEW'
              : '5-DAY VIEW'
            : '24H WINDOW';

    if (clipped) {
      clipHtml =
        '<div class="chart-tip-clip">' +
        (rowContext ? '本行显示 ' : '窗口内显示 ') +
        escapeHtml(Time.formatStamp(segStart, Date.now())) +
        ' → ' +
        escapeHtml(Time.formatStamp(segEnd, Date.now())) +
        '</div>';
    }
    if (context === 'five' && record.shutdown > nowMs()) {
      planHtml = '<div class="chart-tip-clip">含未来计划时段，按选框完整统计</div>';
    }

    var html =
      '<div class="chart-tip-head"><i class="chart-tip-dot' +
      (kind === 'sim' ? ' is-sim' : '') +
      '"></i><span>' +
      escapeHtml(Time.formatMonthDay(record.start) + ' · ' + Time.weekdayCN(record.start)) +
      '</span><span class="chart-tip-type ' +
      kind +
      '">' +
      (kind === 'sim' ? '模拟机' : '真机') +
      '</span><span class="chart-tip-kicker">' +
      kicker +
      '</span></div>' +
      '<div class="chart-tip-times"><span class="tip-time"><em>开车</em><b>' +
      escapeHtml(startInfo.clock) +
      '</b></span><span class="chart-tip-arrow">→</span><span class="tip-time"><em>关车</em>' +
      (endInfo.dayLabel
        ? '<span class="tip-day">' + escapeHtml(endInfo.dayLabel) + '</span>'
        : '') +
      '<b>' +
      escapeHtml(endInfo.clock) +
      '</b></span></div>' +
      '<div class="chart-tip-meta"><span>飞行 <b>' +
      Time.formatHM(durations.flightMinutes).text +
      '</b></span><i></i>' +
      (hasAir
        ? '<span>空中 <b>' + Time.formatHM(durations.airMinutes).text + '</b></span>'
        : '<span class="tip-note">' +
          (kind === 'sim' ? '模拟机 · 不计空中' : '仅开关车 · 未记录空中') +
          '</span>') +
      '</div>' +
      clipHtml +
      planHtml;

    return html;
  }

  function positionChartTip(seg) {
    var tip = dom.chartTip;
    if (!tip) return;
    var rect = seg.getBoundingClientRect();
    var tw = tip.offsetWidth || 240;
    var th = tip.offsetHeight || 110;
    var gap = 12;
    var margin = 10;
    var center = rect.left + rect.width / 2;
    var left = Math.max(margin, Math.min(window.innerWidth - tw - margin, center - tw / 2));
    var spaceAbove = rect.top - margin;
    var spaceBelow = window.innerHeight - rect.bottom - margin;
    var below = spaceAbove < th + gap && spaceBelow > spaceAbove;
    var top = below ? rect.bottom + gap : rect.top - th - gap;
    top = Math.max(margin, Math.min(window.innerHeight - th - margin, top));

    tip.style.left = Math.round(left) + 'px';
    tip.style.top = Math.round(top) + 'px';
    tip.classList.toggle('is-below', below);
    tip.style.setProperty('--tip-arrow', Math.max(16, Math.min(tw - 16, center - left)).toFixed(1) + 'px');
  }

  function showChartTip(seg) {
    if (!seg || !seg.isConnected || !dom.chartTip) return;
    clearTipTimer();
    var html = buildChartTipData(seg);
    if (!html) {
      hideChartTip();
      return;
    }
    activeTipSeg = seg;
    dom.chartTip.innerHTML = html;
    dom.chartTip.setAttribute('aria-hidden', 'false');
    positionChartTip(seg);
    dom.chartTip.classList.add('is-visible');
  }

  function bindSegmentTooltips() {
    document.addEventListener('pointerover', function (event) {
      var seg = closestSegment(event.target);
      if (seg) showChartTip(seg);
    });
    document.addEventListener('pointerout', function (event) {
      var seg = closestSegment(event.target);
      if (seg) scheduleHideChartTip(seg);
    });
    document.addEventListener('focusin', function (event) {
      var seg = closestSegment(event.target);
      if (seg) showChartTip(seg);
    });
    document.addEventListener('focusout', function (event) {
      var seg = closestSegment(event.target);
      if (seg) scheduleHideChartTip(seg);
    });
    document.addEventListener('click', function (event) {
      var seg = closestSegment(event.target);
      if (!seg || !isCoarsePointer()) return;
      if (tipPinned === seg) {
        tipPinned = null;
        hideChartTip();
      } else {
        tipPinned = seg;
        showChartTip(seg);
      }
    });
    document.addEventListener('pointerdown', function (event) {
      if (!tipPinned) return;
      var seg = closestSegment(event.target);
      if (!seg || seg !== tipPinned) {
        tipPinned = null;
        hideChartTip();
      }
    });
  }

  function updateWeekState() {
    var open = weekPinned || ((weekHover || weekFocus) && !weekSuppressed);
    weekOpen = open;
    var detailLabel = weekDetailLabel();
    var shortLabel = weekMode === 'calendar' ? '逐日明细' : '逐 24 小时明细';

    if (dom.weekCard) dom.weekCard.classList.toggle('is-open', open);
    if (dom.weekToggle) {
      dom.weekToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      dom.weekToggle.setAttribute(
        'aria-label',
        open ? '收起最近 7 天' + detailLabel : '展开最近 7 天' + detailLabel
      );
      dom.weekToggle.setAttribute(
        'title',
        open ? '悬停 / 点按收起' + shortLabel : '悬停 / 点按展开' + shortLabel
      );
    }
    if (dom.weekDetail) dom.weekDetail.setAttribute('aria-hidden', open ? 'false' : 'true');
    if (!open) hideChartTip();
  }

  function handleWeekToggle() {
    clearWeekHoverTimer();
    if (weekOpen) {
      if (weekPinned) {
        weekPinned = false;
        weekSuppressed = true;
      } else {
        weekPinned = true;
        weekSuppressed = false;
      }
    } else {
      weekPinned = true;
      weekSuppressed = false;
    }
    updateWeekState();
  }

  function clearWeekHoverTimer() {
    if (weekHoverTimer) {
      clearTimeout(weekHoverTimer);
      weekHoverTimer = null;
    }
  }

  function bindWeekInteractions() {
    if (!dom.weekCard) return;

    dom.weekCard.addEventListener('pointerenter', function (event) {
      if (event.pointerType === 'touch' || isCoarsePointer()) return;
      // Tiny hover-intent delay: moving across the card on the way to the
      // month card below should not force the detail open.
      clearWeekHoverTimer();
      weekHoverTimer = setTimeout(function () {
        weekHoverTimer = null;
        weekHover = true;
        weekSuppressed = false;
        updateWeekState();
      }, 130);
    });

    dom.weekCard.addEventListener('pointerleave', function (event) {
      if (event.pointerType === 'touch' || isCoarsePointer()) return;
      clearWeekHoverTimer();
      weekHover = false;
      weekSuppressed = false;
      updateWeekState();
    });

    dom.weekCard.addEventListener('focusin', function (event) {
      if (isFocusVisible(event.target)) {
        weekFocus = true;
        updateWeekState();
      }
    });

    dom.weekCard.addEventListener('focusout', function (event) {
      if (!event.relatedTarget || !dom.weekCard.contains(event.relatedTarget)) {
        weekFocus = false;
        weekSuppressed = false;
        updateWeekState();
      }
    });

    if (dom.weekToggle) {
      dom.weekToggle.addEventListener('click', function (event) {
        event.stopPropagation();
        handleWeekToggle();
      });
    }

    dom.weekModeBtns.forEach(function (button) {
      button.addEventListener('click', function (event) {
        event.stopPropagation();
        var next = button.getAttribute('data-week-mode') === 'calendar' ? 'calendar' : 'rolling';
        if (next === weekMode) return;
        weekMode = next;
        saveWeekModePreference();
        hideChartTip();
        updateWeekState();
        refreshStats(nowMs());
        requestScrollUI();
      });
    });

    // On touch devices there is no hover: tapping anywhere on the compact
    // card (except the detail panel itself) opens/closes the detail.
    dom.weekCard.addEventListener('click', function (event) {
      if (!isCoarsePointer()) return;
      if (event.target.closest && event.target.closest('.week-detail')) return;
      if (event.target.closest && event.target.closest('.week-toggle')) return;
      if (event.target.closest && event.target.closest('.week-mode-switch')) return;
      handleWeekToggle();
    });

    dom.weekCard.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && weekOpen) {
        event.preventDefault();
        clearWeekHoverTimer();
        weekPinned = false;
        weekHover = false;
        weekFocus = false;
        weekSuppressed = true;
        updateWeekState();
      }
    });

    document.addEventListener('pointerdown', function (event) {
      if (!weekPinned || !dom.weekCard || dom.weekCard.contains(event.target)) return;
      clearWeekHoverTimer();
      weekPinned = false;
      weekHover = false;
      weekFocus = false;
      weekSuppressed = true;
      updateWeekState();
    });
  }

function updateMonthState() {
  var open = monthPinned || ((monthHover || monthFocus) && !monthSuppressed);
  monthOpen = open;
  if (!open) {
    if (monthDayViewDate) {
      monthDayViewDate = null;
      syncMonthDayView();
    }
    hideMonthDayTip();
  }

    if (dom.monthCard) dom.monthCard.classList.toggle('is-open', open);
    if (dom.monthToggle) {
      dom.monthToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      dom.monthToggle.setAttribute(
        'aria-label',
        open ? '收起本月逐日飞行日历' : '展开本月逐日飞行日历'
      );
      dom.monthToggle.setAttribute(
        'title',
        open ? '悬停 / 点按收起本月逐日日历' : '悬停 / 点按展开本月逐日日历'
      );
    }
    if (dom.monthDetail) dom.monthDetail.setAttribute('aria-hidden', open ? 'false' : 'true');
  }

  function handleMonthToggle() {
    clearMonthHoverTimer();
    if (monthOpen) {
      if (monthPinned) {
        monthPinned = false;
        monthSuppressed = true;
      } else {
        monthPinned = true;
        monthSuppressed = false;
      }
    } else {
      monthPinned = true;
      monthSuppressed = false;
    }
    updateMonthState();
  }

  function clearMonthHoverTimer() {
    if (monthHoverTimer) {
      clearTimeout(monthHoverTimer);
      monthHoverTimer = null;
    }
  }

  function bindMonthInteractions() {
    if (!dom.monthCard) return;

    dom.monthCard.addEventListener('pointerenter', function (event) {
      if (event.pointerType === 'touch' || isCoarsePointer()) return;
      clearMonthHoverTimer();
      monthHoverTimer = setTimeout(function () {
        monthHoverTimer = null;
        monthHover = true;
        monthSuppressed = false;
        updateMonthState();
      }, 130);
    });

    dom.monthCard.addEventListener('pointerleave', function (event) {
      if (event.pointerType === 'touch' || isCoarsePointer()) return;
      clearMonthHoverTimer();
      monthHover = false;
      monthSuppressed = false;
      updateMonthState();
    });

    dom.monthCard.addEventListener('focusin', function (event) {
      if (isFocusVisible(event.target)) {
        monthFocus = true;
        updateMonthState();
      }
    });

    dom.monthCard.addEventListener('focusout', function (event) {
      if (!event.relatedTarget || !dom.monthCard.contains(event.relatedTarget)) {
        monthFocus = false;
        monthSuppressed = false;
        updateMonthState();
      }
    });

    if (dom.monthToggle) {
      dom.monthToggle.addEventListener('click', function (event) {
        event.stopPropagation();
        handleMonthToggle();
      });
    }

    dom.monthCard.addEventListener('click', function (event) {
      if (!isCoarsePointer()) return;
      if (event.target.closest && event.target.closest('.month-detail')) return;
      if (event.target.closest && event.target.closest('.month-toggle')) return;
      handleMonthToggle();
    });

    dom.monthCard.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && monthOpen) {
        event.preventDefault();
        clearMonthHoverTimer();
        monthPinned = false;
        monthHover = false;
        monthFocus = false;
        monthSuppressed = true;
        updateMonthState();
      }
    });

    document.addEventListener('pointerdown', function (event) {
      if (!monthPinned || !dom.monthCard || dom.monthCard.contains(event.target)) return;
      clearMonthHoverTimer();
      monthPinned = false;
      monthHover = false;
      monthFocus = false;
      monthSuppressed = true;
      updateMonthState();
    });
  }

  function setHeroTop(stat, start, end, context, refNow) {
    var isLive = context === 'live';
    var isCalendar = context === 'calendar';
    var isFive = context === 'five';
    var any168 = view24 === 'any168';
    var totalMinutes = stat.flightMinutes;
    var totalText = Time.formatHM(totalMinutes).text;

    if (dom.stat24.textContent !== totalText) {
      dom.stat24.textContent = totalText;
      dom.stat24.classList.remove('is-bumping');
      // Restart the small value transition without forcing a layout on every tick.
      void dom.stat24.offsetWidth;
      dom.stat24.classList.add('is-bumping');
    }
    dom.stat24.setAttribute(
      'aria-label',
      (isLive ? '最近连续 24 小时' : any168 ? '任意连续 168 小时' : '任意连续 24 小时') +
        '飞行时间：' +
        Time.formatDurationLabel(totalMinutes) +
        '（真机 ' +
        Time.formatHM(stat.realMinutes).text +
        '，模拟机 ' +
        Time.formatHM(stat.simMinutes).text +
        '）'
    );
    dom.stat24Minutes.textContent = String(totalMinutes);
    dom.stat24Count.textContent =
      formatFlightCount(stat.count) + ' · 空中 ' + Time.formatHM(stat.airMinutes).text;
    dom.heroSplit.innerHTML = splitMarkup(stat);
    dom.range24.textContent =
      Time.formatStamp(start, refNow) + ' → ' + Time.formatStamp(end, refNow);

    dom.modeSwitch.dataset.mode = isLive ? 'live' : any168 ? 'any168' : 'any';
    dom.modeLive.classList.toggle('is-active', isLive);
    dom.modeAny.classList.toggle('is-active', !isLive && !any168);
    dom.modeAny168.classList.toggle('is-active', !isLive && any168);
    dom.modeLive.setAttribute('aria-pressed', String(isLive));
    dom.modeAny.setAttribute('aria-pressed', String(!isLive && !any168));
    dom.modeAny168.setAttribute('aria-pressed', String(!isLive && any168));
    // Every mode now promotes the interval into the same high-contrast strip:
    // live 24H, rolling/calendar week, month, and arbitrary windows all answer
    // "which interval am I looking at?" the same way.
    if (dom.heroRange) dom.heroRange.classList.add('is-window');
    dom.livePanel.hidden = !isLive;
    dom.anyPanel.hidden = isLive;
    dom.calendarView.hidden = !isCalendar;
    dom.fiveView.hidden = !isFive;
    document.body.dataset.heroMode = context;
    document.body.dataset.heroSpan = any168 ? '168' : '24';
    updateAnyChrome();

    if (isLive) {
      dom.heroKicker.textContent = 'ROLLING 24H WINDOW';
      dom.stat24Title.textContent = '最近连续 24 小时';
      dom.heroTag.textContent = '连续滚动 · 非自然日';
      dom.heroRangeLabel.textContent = '统计区间';
      dom.heroUpdatedLabel.textContent = '更新于';
      dom.heroFootText.textContent =
        '按「飞行时间 = 关车 − 开车」与实际重叠部分统计；未来计划到达后才计入；每段按真机 / 模拟机着色。';
    } else if (any168 && isCalendar) {
      dom.heroKicker.textContent = 'PICK ANY 168 HOURS';
      dom.stat24Title.textContent = '任意连续 168 小时';
      dom.heroTag.textContent = '月历选日 · 168H 窗口';
      dom.heroRangeLabel.textContent = '统计区间';
      dom.heroUpdatedLabel.textContent = '选日即更新';
      dom.heroFootText.textContent =
        '点选一天作为起点 → 展开 8 天；拖动或微调 168H 选框调整起点时刻；窗口按所选时段完整统计（含未来计划）。';
    } else if (any168) {
      dom.heroKicker.textContent = 'PICK ANY 168 HOURS';
      dom.stat24Title.textContent = '任意连续 168 小时';
      dom.heroTag.textContent = '拖动 168H 选框 · 8 天视图';
      dom.heroRangeLabel.textContent = '选框区间';
      dom.heroUpdatedLabel.textContent = '拖动即更新';
      dom.heroFootText.textContent =
        '拖动或微调 168H 选框，上方总计按选框完整统计（含未来计划）；每行右侧为当日小计。';
    } else if (isCalendar) {
      dom.heroKicker.textContent = 'PICK ANY 24 HOURS';
      dom.stat24Title.textContent = '任意连续 24 小时';
      dom.heroTag.textContent = '月历选日 · 自然日窗口';
      dom.heroRangeLabel.textContent = '统计区间';
      dom.heroUpdatedLabel.textContent = '选日即更新';
      dom.heroFootText.textContent =
        '点选一天 → 展开前后 5 天；拖动 24H 选框查看任意连续 24 小时；窗口按所选时段完整统计（含未来计划）。';
    } else {
      dom.heroKicker.textContent = 'PICK ANY 24 HOURS';
      dom.stat24Title.textContent = '任意连续 24 小时';
      dom.heroTag.textContent = '拖动 24H 选框 · 可进入未来';
      dom.heroRangeLabel.textContent = '选框区间';
      dom.heroUpdatedLabel.textContent = '拖动即更新';
      dom.heroFootText.textContent =
        '拖动 24H 选框，上方总计按选框完整统计（含未来计划）；每行右侧为当日小计。';
    }

    if (dom.updatedAt) {
      dom.updatedAt.hidden = !isLive;
      if (isLive) dom.updatedAt.textContent = Time.formatClock(refNow);
    }
  }

  function updateStatBlocks(stats) {
    var nowRef = stats.now;
    var week = currentWeekData(stats);
    var f168 = Time.formatHM(week.window.flightMinutes);
    var fMonth = Time.formatHM(stats.month.flightMinutes);

    updateWeekCardChrome(week);
    dom.stat168.textContent = f168.text;
    dom.stat168Sub.textContent =
      formatFlightCount(week.window.count) +
      ' · 空中 ' +
      Time.formatHM(week.window.airMinutes).text;
    dom.split168.innerHTML = splitMarkup(week.window);
    dom.range168.textContent =
      Time.formatStamp(week.window.start, nowRef) + ' → ' + Time.formatStamp(nowRef, nowRef);
    dom.stat168.setAttribute(
      'aria-label',
      (week.mode === 'calendar' ? '最近 7 个日历日' : '最近 7 天（连续 168 小时）') +
        '飞行时间：' +
        Time.formatDurationLabel(week.window.flightMinutes) +
        '（真机 ' +
        Time.formatHM(week.window.realMinutes).text +
        '，模拟机 ' +
        Time.formatHM(week.window.simMinutes).text +
        '）'
    );
    renderBars(week, nowRef);
    renderWeekRows(week, nowRef);

    dom.monthTag.textContent = Time.formatMonthLabel(nowRef);
    dom.statMonth.textContent = fMonth.text;
    dom.statMonthSub.textContent =
      formatFlightCount(stats.month.count) +
      ' · 空中 ' +
      Time.formatHM(stats.month.airMinutes).text;
    dom.splitMonth.innerHTML = splitMarkup(stats.month);
    dom.rangeMonth.textContent =
      Time.formatStamp(stats.monthStart, nowRef) + ' → ' + Time.formatStamp(nowRef, nowRef);
    dom.statMonth.setAttribute(
      'aria-label',
      '本月飞行时间：' +
        Time.formatDurationLabel(stats.month.flightMinutes) +
        '（真机 ' +
        Time.formatHM(stats.month.realMinutes).text +
        '，模拟机 ' +
        Time.formatHM(stats.month.simMinutes).text +
        '）'
    );
    renderMonthStrip(stats);
    renderMonthDetail(stats);

    dom.dock168.textContent = f168.text;
    dom.dockMonth.textContent = fMonth.text;
  }

  function updateWeekCardChrome(week) {
    var calendar = week.mode === 'calendar';
    if (dom.weekKicker) dom.weekKicker.textContent = calendar ? 'LAST 7 CALENDAR DAYS' : 'ROLLING 168 HOURS';
    if (dom.stat168Title) {
      dom.stat168Title.textContent = calendar ? '最近 7 个日历日' : '最近连续 168H';
    }
    if (dom.weekTag) dom.weekTag.textContent = calendar ? '7 日' : '168H';
    if (dom.weekBarUnit) dom.weekBarUnit.textContent = calendar ? '每日' : '每柱 24h';
    if (dom.weekFootMode) dom.weekFootMode.textContent = calendar ? '日历日窗口' : '连续窗口';
    if (dom.dock168Label) dom.dock168Label.textContent = calendar ? '7 天' : '168H';
    if (dom.weekDetailKicker) {
      dom.weekDetailKicker.textContent = calendar ? '7 CALENDAR DAYS · DETAIL' : '7 × 24H · DETAIL';
    }
    if (dom.weekDetailTitle) dom.weekDetailTitle.textContent = weekDetailLabel();
    if (dom.weekDetailHint) {
      dom.weekDetailHint.innerHTML = calendar
        ? '每行是一个自然日（00:00–24:00）；今天只显示已发生部分；<span class="for-hover">悬停</span><span class="for-touch">点按</span>橙色 / 蓝色段查看该次飞行的开车与关车时间。'
        : '每行是一个连续的 24 小时窗口；<span class="for-hover">悬停</span><span class="for-touch">点按</span>橙色 / 蓝色段查看该次飞行的开车与关车时间。';
    }
    dom.weekModeBtns.forEach(function (button) {
      var active = button.getAttribute('data-week-mode') === week.mode;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    if (dom.weekCard) dom.weekCard.setAttribute('data-week-mode', week.mode);
  }

  function updateAnyChrome() {
    var any168 = isAny168();
    if (dom.windowFrameLabel) dom.windowFrameLabel.textContent = any168 ? '168H 选框' : '24H 选框';
    if (dom.frameTag) dom.frameTag.textContent = any168 ? '168H' : '24H';
    if (dom.windowFrame) {
      dom.windowFrame.setAttribute(
        'aria-label',
        (any168 ? '168 小时' : '24 小时') +
          '选框；左右方向键按 1 分钟移动，Shift 每次 15 分钟，PageUp/PageDown 1 小时，Home/End 到边界'
      );
    }
    if (dom.windowStrip) dom.windowStrip.classList.toggle('is-wide', any168);
    if (dom.stripDays) dom.stripDays.classList.toggle('is-wide', any168);
    if (dom.calSub) {
      dom.calSub.textContent = any168 ? '点选一天作为起点，展开 8 天窗口' : '点选一天，展开前后 5 天';
    }
    if (dom.calHint) {
      dom.calHint.textContent = any168
        ? '有飞行记录的日期会标出；点一天作为 168H 起点'
        : '有飞行记录的日期会标出；点一天进入 5 天视图';
    }
  }

  function ensureAnyState(ts) {
    if (anyInitialized) return;
    var ref = Time.floorMinute(ts);
    anyDate = Time.startOfDay(ref);
    anyWindowStart = anyDate;
    calMonth = Time.startOfMonth(ref);
    anyView = 'calendar';
    anyInitialized = true;
  }

  function setView24(mode) {
    var next = mode === 'any168' ? 'any168' : mode === 'any' ? 'any' : 'live';
    if (next === view24) return;
    hideChartTip();
    view24 = next;
    if (next !== 'live') {
      anyInitialized = false;
      ensureAnyState(nowMs());
    }
    refreshStats(nowMs());
    requestScrollUI();
  }

  function dateStartFromISO(value) {
    var parts = Time.parseDate(value, nowMs());
    if (!parts) return null;
    return Time.makeLocalDate(parts.year, parts.month, parts.day, 0, 0, 0, 0);
  }

  function marksForDay(dayStart) {
    var stat = Calc.windowStats(records, dayStart, Time.addDays(dayStart, 1));
    return { real: stat.realMinutes > 0, sim: stat.simMinutes > 0 };
  }

  function renderCalendar(refNow) {
    if (!calMonth) calMonth = Time.startOfMonth(refNow);
    var refDate = new Date(calMonth);
    var year = refDate.getFullYear();
    var month = refDate.getMonth();
    var todayStart = Time.startOfDay(refNow);
    dom.calTitle.textContent = year + ' 年 ' + (month + 1) + ' 月';

    var first = Time.makeLocalDate(year, month + 1, 1, 0, 0, 0, 0);
    var offset = (new Date(first).getDay() + 6) % 7;
    var days = Time.daysInMonth(first);
    var cells = Math.ceil((offset + days) / 7) * 7;
    var html = '';

    for (var i = 0; i < cells; i++) {
      var ts = Time.addDays(first, i - offset);
      var date = new Date(ts);
      var inMonth = date.getMonth() === month && date.getFullYear() === year;
      var marks = marksForDay(ts);
      var isToday = ts === todayStart;
      var isSelected = sameDay(ts, anyDate);
      var isFuture = ts > todayStart;
      var classes = [
        'v2-cal-cell',
        inMonth ? '' : 'is-out',
        marks.real || marks.sim ? 'is-marked' : '',
        isToday ? 'is-today' : '',
        isSelected ? 'is-selected' : '',
        isFuture ? 'is-future' : ''
      ]
        .filter(Boolean)
        .join(' ');

      var bits = [Time.formatMonthDay(ts), Time.weekdayCN(ts)];
      if (isToday) bits.push('今天');
      if (isFuture) bits.push('未来');
      if (marks.real) bits.push('有真机记录');
      if (marks.sim) bits.push('有模拟机记录');
      var markHtml = (marks.real ? '<i class="real"></i>' : '') + (marks.sim ? '<i class="sim"></i>' : '');

      html +=
        '<button type="button" class="' +
        classes +
        '" data-date="' +
        Time.formatDateISO(ts) +
        '"' +
        (inMonth ? '' : ' disabled tabindex="-1"') +
        ' aria-label="' +
        escapeHtml(bits.join('，')) +
        '">' +
        '<span class="cal-num">' +
        date.getDate() +
        '</span>' +
        (isToday ? '<i class="cal-today-tag">今</i>' : '') +
        '<span class="cal-marks" aria-hidden="true">' +
        markHtml +
        '</span></button>';
    }
    dom.calGrid.innerHTML = html;
  }

  function fiveSplitMarkup(stat, isFuture) {
    if (stat.flightMinutes <= 0) {
      return (
        '<span class="five-total-split"><span class="is-zero">' +
        (isFuture ? '未来' : '无记录') +
        '</span></span>'
      );
    }
    return (
      '<span class="five-total-split">' +
      '<span class="ft real' +
      (stat.realMinutes > 0 ? '' : ' is-zero') +
      '">真 ' +
      Time.formatHM(stat.realMinutes).text +
      '</span>' +
      '<span class="ft sim' +
      (stat.simMinutes > 0 ? '' : ' is-zero') +
      '">模 ' +
      Time.formatHM(stat.simMinutes).text +
      '</span>' +
      '</span>'
    );
  }

  function updateFrameUI(refNow) {
    var selected = anyDate;
    var bounds = anyWindowBounds(selected);
    var stripStart = bounds.stripStart;
    var stripEnd = bounds.stripEnd;
    var stripSpan = stripEnd - stripStart;
    var frameSpan = bounds.span;
    anyWindowStart = Math.max(bounds.minStart, Math.min(bounds.maxStart, anyWindowStart));
    var windowEnd = anyWindowStart + frameSpan;

    if (dom.windowFrame) {
      dom.windowFrame.style.left = (((anyWindowStart - stripStart) / stripSpan) * 100).toFixed(4) + '%';
      dom.windowFrame.style.width = ((frameSpan / stripSpan) * 100).toFixed(4) + '%';
      dom.windowFrame.setAttribute('aria-valuemin', '0');
      dom.windowFrame.setAttribute(
        'aria-valuemax',
        String(Math.round((bounds.maxStart - bounds.minStart) / Time.MINUTE_MS))
      );
      dom.windowFrame.setAttribute(
        'aria-valuenow',
        String(Math.round((anyWindowStart - bounds.minStart) / Time.MINUTE_MS))
      );
      dom.windowFrame.setAttribute(
        'aria-valuetext',
        Time.formatStamp(anyWindowStart, refNow) + ' 至 ' + Time.formatStamp(windowEnd, refNow)
      );
    }
    if (dom.windowHint) {
      dom.windowHint.innerHTML =
        '窗尾 <b>' + escapeHtml(Time.formatStamp(windowEnd, refNow)) + '</b>' +
        (windowEnd > refNow ? ' · 含未来时段' : '');
    }
  }

  function renderFive(refNow) {
    var todayStart = Time.startOfDay(refNow);
    var selected = anyDate;
    var count = anyRowCount();
    var stripStart = anyStripStart(selected);
    var stripEnd = anyStripEnd(selected);
    var stripSpan = stripEnd - stripStart;
    var firstDay = anyRowDay(selected, 0);
    var lastDay = anyRowDay(selected, count - 1);

    dom.fiveRange.textContent =
      Time.formatMonthDayDot(firstDay) + ' – ' + Time.formatMonthDayDot(lastDay);
    dom.fiveSub.textContent =
      (isAny168() ? '起始 ' : '选中 ') +
      Time.formatMonthDayDot(selected) +
      ' ' +
      Time.weekdayCN(selected) +
      (sameDay(selected, todayStart) ? ' · 今天' : '');

    var rowsHtml = '';
    for (var i = 0; i < count; i++) {
      var dayStart = anyRowDay(selected, i);
      var dayEnd = Time.addDays(dayStart, 1);
      var stat = Calc.windowStats(records, dayStart, dayEnd);
      var isToday = dayStart === todayStart;
      var isFuture = dayStart > todayStart;
      var isSelected = sameDay(dayStart, selected);
      var daySpan = dayEnd - dayStart;
      var segHtml = '';

      stat.segments.forEach(function (segment) {
        var record = findRecord(segment.id);
        if (!record) return;
        var left = ((segment.start - dayStart) / daySpan) * 100;
        var width = ((segment.end - segment.start) / daySpan) * 100;
        left = Math.max(0, Math.min(100, left));
        width = Math.max(0.6, Math.min(width, 100 - left));
        segHtml += buildSegmentButton(record, segment, 'five', 'v2-five-seg', left, width);
      });

      var nowLine =
        isToday && refNow >= dayStart && refNow < dayEnd
          ? '<i class="five-now" style="left:' + (((refNow - dayStart) / daySpan) * 100).toFixed(3) + '%" aria-hidden="true"></i>'
          : '';
      var totalText = stat.flightMinutes > 0 ? Time.formatHM(stat.flightMinutes).text : '—';
      var rowClasses = [
        'v2-five-row',
        isSelected ? 'is-selected' : '',
        isToday ? 'is-today' : '',
        isFuture ? 'is-future' : ''
      ]
        .filter(Boolean)
        .join(' ');
      var dateSub =
        Time.weekdayCN(dayStart) +
        (isAny168() && isSelected ? ' · 起始' : '') +
        (isToday ? ' · 今天' : '') +
        (isFuture ? ' · 未来' : '');
      var trackAria =
        Time.formatMonthDay(dayStart) +
        ' ' +
        Time.weekdayCN(dayStart) +
        (stat.flightMinutes > 0
          ? '，' +
            stat.count +
            ' 次飞行，真机 ' +
            Time.formatDurationLabel(stat.realMinutes) +
            '，模拟机 ' +
            Time.formatDurationLabel(stat.simMinutes) +
            '，共 ' +
            Time.formatDurationLabel(stat.flightMinutes)
          : '，无飞行');
      var emptyLabel = isFuture ? '未来 · 暂无记录' : '暂无记录';

      rowsHtml +=
        '<div class="' +
        rowClasses +
        '" style="--i:' +
        i +
        '">' +
        '<div class="five-date"><b>' +
        Time.formatMonthDayDot(dayStart) +
        '</b><span>' +
        dateSub +
        '</span></div>' +
        '<div class="v2-five-track' +
        (segHtml ? '' : ' is-empty') +
        '" role="group" aria-label="' +
        escapeHtml(trackAria) +
        '">' +
        (segHtml || '<span class="five-empty-label">' + emptyLabel + '</span>') +
        nowLine +
        '</div>' +
        '<div class="five-total' +
        (stat.flightMinutes > 0 ? '' : ' is-empty') +
        '"><b>' +
        totalText +
        '</b>' +
        fiveSplitMarkup(stat, isFuture) +
        '</div></div>';
    }
    dom.fiveRows.innerHTML = rowsHtml;

    var stripStat = Calc.windowStats(records, stripStart, stripEnd);
    var stripHtml = '';
    stripStat.segments.forEach(function (segment) {
      var record = findRecord(segment.id);
      if (!record) return;
      var left = ((segment.start - stripStart) / stripSpan) * 100;
      var width = ((segment.end - segment.start) / stripSpan) * 100;
      var kind = recordKind(record);
      var plan = record.shutdown > refNow ? ' is-plan' : '';
      stripHtml +=
        '<span class="v2-strip-seg ' +
        kind +
        plan +
        '" style="left:' +
        Math.max(0, Math.min(100, left)).toFixed(4) +
        '%;width:' +
        Math.min(100, Math.max(0.4, width)).toFixed(4) +
        '%"></span>';
    });
    dom.stripTrack.innerHTML = stripHtml;

    if (refNow >= stripStart && refNow < stripEnd) {
      dom.stripNow.hidden = false;
      dom.stripNow.style.left = (((refNow - stripStart) / stripSpan) * 100).toFixed(3) + '%';
    } else {
      dom.stripNow.hidden = true;
    }

    var daysHtml = '';
    for (var d = 0; d < count; d++) {
      var day = Time.addDays(stripStart, d);
      var dayClasses = [
        sameDay(day, selected) ? 'is-selected' : '',
        day === todayStart ? 'is-today' : '',
        day > todayStart ? 'is-future' : ''
      ]
        .filter(Boolean)
        .join(' ');
      daysHtml +=
        '<span class="' +
        dayClasses +
        '">' +
        (isAny168()
          ? Time.formatMonthDayDot(day)
          : Time.formatMonthDayDot(day) + ' · ' + Time.weekdayCN(day).replace('周', '')) +
        '</span>';
    }
    dom.stripDays.innerHTML = daysHtml;
    updateFrameUI(refNow);
  }

  function renderAny(ts) {
    ensureAnyState(ts);
    var refNow = Time.floorMinute(ts);
    var span = anySpanMs();
    if (anyView === 'calendar') {
      anyWindowStart = anyDate;
      var start = anyDate;
      var end = start + span;
      var stat = Calc.windowStats(records, start, end);
      setHeroTop(stat, start, end, 'calendar', refNow);
      renderCalendar(refNow);
      return;
    }

    var bounds = anyWindowBounds(anyDate);
    anyWindowStart = Math.max(bounds.minStart, Math.min(bounds.maxStart, anyWindowStart));
    var windowEnd = anyWindowStart + bounds.span;
    var fiveStat = Calc.windowStats(records, anyWindowStart, windowEnd);
    setHeroTop(fiveStat, anyWindowStart, windowEnd, 'five', refNow);
    renderFive(refNow);
  }

  function renderLiveHero(stats) {
    setHeroTop(stats.window24, stats.window24.start, stats.now, 'live', stats.now);
    renderTimeline(stats.window24);
  }

  function refreshStats(ts) {
    hideChartTip();
    var stats = Calc.computeStats(records, ts);
    lastMinute = stats.now;
    updateStatBlocks(stats);
    if (isAnyView()) {
      renderAny(ts);
    } else {
      renderLiveHero(stats);
    }
    dom.dock24.textContent = dom.stat24.textContent;
  }

  function renderClock(ts) {
    dom.headerDate.textContent = Time.formatHeaderDate(ts);
    dom.headerTime.textContent = Time.formatClock(ts, true);
    try {
      dom.headerTime.setAttribute('datetime', new Date(ts).toISOString());
    } catch (err) {
      // Ignore browsers without ISO support.
    }
  }

  /* ---------- Records ---------- */

  function buildChainNode(record, ts, label) {
    var offset = dayOffsetFromStart(record, ts);
    return (
      '<div class="chain-node"><b>' +
      Time.formatClock(ts) +
      (offset > 0 ? '<i class="day-plus">+' + offset + '</i>' : '') +
      '</b><span>' +
      label +
      '</span></div>'
    );
  }

  function renderRecords() {
    var sorted = records.slice().sort(function (a, b) {
      if (b.start !== a.start) return b.start - a.start;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });

    dom.recordsCount.textContent = sorted.length + ' 条';
    var flashId = highlightId;
    highlightId = null;

    if (!sorted.length) {
      dom.recordsList.hidden = true;
      dom.recordsEmpty.hidden = false;
      dom.recordsList.innerHTML = '';
      if (dom.sortNote) dom.sortNote.hidden = true;
      requestScrollUI();
      return;
    }

    dom.recordsList.hidden = false;
    dom.recordsEmpty.hidden = true;
    if (dom.sortNote) dom.sortNote.hidden = false;

    var html = sorted
      .map(function (record) {
        var dateBlock = Time.formatDateBlock(record.start, nowMs());
        var durations = Calc.durationsOf(record);
        var kind = recordKind(record);
        var hasAir = recordHasAir(record);
        var startLabel = Time.formatMonthDay(record.start) + ' ' + Time.formatClock(record.start);
        var endSameDay = Time.startOfDay(record.shutdown) === Time.startOfDay(record.start);
        var endLabel =
          (endSameDay ? '' : Time.formatMonthDay(record.shutdown) + ' ') +
          Time.formatClock(record.shutdown);
        var aria =
          startLabel +
          ' 至 ' +
          endLabel +
          '，' +
          (kind === 'sim' ? '模拟机' : '真机') +
          '，飞行 ' +
          Time.formatDurationLabel(durations.flightMinutes) +
          (hasAir ? '，空中 ' + Time.formatDurationLabel(durations.airMinutes) : '，未记录空中时间');
        var editAria = '编辑 ' + startLabel + ' 的记录';
        var deleteAria = '删除 ' + startLabel + ' 的记录';
        var note =
          kind === 'sim'
            ? '不计空中'
            : hasAir
              ? '完整记录 · 含空中'
              : '仅开关车 · 未记录空中';

        var chain =
          buildChainNode(record, record.start, '开车') +
          '<i class="chain-link"></i>' +
          (hasAir
            ? buildChainNode(record, record.takeoff, '起飞') +
              '<i class="chain-link is-air"></i>' +
              buildChainNode(record, record.landing, '落地') +
              '<i class="chain-link"></i>'
            : '') +
          buildChainNode(record, record.shutdown, '关车');

        return (
          '<article class="record v2-record' +
          (kind === 'sim' ? ' is-sim' : '') +
          (record.id === flashId ? ' is-new' : '') +
          '" data-id="' +
          escapeHtml(record.id) +
          '" aria-label="' +
          escapeHtml(aria) +
          '">' +
          '<div class="record-date"><span class="record-day">' +
          dateBlock.day +
          '</span><span class="record-meta">' +
          escapeHtml(dateBlock.meta) +
          '</span></div>' +
          '<div class="record-main">' +
          '<div class="record-tags"><span class="record-type ' +
          kind +
          '">' +
          (kind === 'sim' ? '模拟机' : '真机') +
          '</span><span class="record-kind-note">' +
          note +
          '</span></div>' +
          '<div class="chain" aria-hidden="true">' +
          chain +
          '</div></div>' +
          '<div class="record-durs">' +
          '<span class="record-dur is-flight"><em>飞行</em><b>' +
          Time.formatHM(durations.flightMinutes).text +
          '</b></span>' +
          (hasAir
            ? '<span class="record-dur is-air"><em>空中</em><b>' +
              Time.formatHM(durations.airMinutes).text +
              '</b></span>'
            : '') +
          '</div>' +
          '<div class="record-actions">' +
          '<button class="icon-btn" type="button" data-action="edit" aria-label="' +
          escapeHtml(editAria) +
          '" title="编辑记录">' +
          ICON_EDIT +
          '</button>' +
          '<button class="icon-btn" type="button" data-action="delete" aria-label="' +
          escapeHtml(deleteAria) +
          '" title="删除记录">' +
          ICON_TRASH +
          '</button>' +
          '</div>' +
          '</article>'
        );
      })
      .join('');

    dom.recordsList.innerHTML = html;
    requestScrollUI();
  }

  /* ---------- Overlays, toasts, status ---------- */

﻿  function updateFeedbackChars() {
    if (!dom.feedbackChars || !dom.feedbackText) return;
    var length = dom.feedbackText.value.length;
    dom.feedbackChars.textContent = length + ' / ' + FEEDBACK_MAX;
    dom.feedbackChars.classList.toggle('is-near', length >= FEEDBACK_MAX - 100);
  }

  function clearFeedbackError() {
    if (dom.feedbackError) {
      dom.feedbackError.hidden = true;
      dom.feedbackError.textContent = '';
    }
    if (dom.feedbackText) {
      dom.feedbackText.classList.remove('has-error');
      dom.feedbackText.removeAttribute('aria-invalid');
    }
  }

  function showFeedbackError(message, focusField) {
    if (dom.feedbackError) {
      dom.feedbackError.textContent = message;
      dom.feedbackError.hidden = false;
    }
    if (focusField !== false && dom.feedbackText) {
      dom.feedbackText.classList.add('has-error');
      dom.feedbackText.setAttribute('aria-invalid', 'true');
      dom.feedbackText.focus();
    }
  }

  function setFeedbackStatus(message) {
    if (dom.feedbackStatus) dom.feedbackStatus.textContent = message;
  }

  function resetFeedbackFields() {
    if (dom.feedbackText) dom.feedbackText.value = '';
    if (dom.feedbackContact) dom.feedbackContact.value = '';
    if (dom.feedbackGotcha) dom.feedbackGotcha.value = '';
    updateFeedbackChars();
  }

  function setFeedbackSending(sending) {
    feedbackSending = sending;
    if (dom.feedbackSubmit) {
      dom.feedbackSubmit.disabled = sending;
      dom.feedbackSubmit.textContent = sending ? '发送中…' : '提交反馈';
    }
    if (dom.feedbackForm) {
      if (sending) dom.feedbackForm.setAttribute('aria-busy', 'true');
      else dom.feedbackForm.removeAttribute('aria-busy');
    }
  }

  function isEmailContact(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || '').trim());
  }

  function feedbackPayload(message, contact) {
    var payload = {
      message: message,
      contact: contact || '未填写',
      submittedAt: Time.formatStamp(nowMs(), nowMs()),
      page: window.location && window.location.href ? window.location.href : '',
      subject: '航迹 SkyLog 反馈',
      _gotcha: dom.feedbackGotcha ? dom.feedbackGotcha.value : ''
    };
    if (isEmailContact(contact)) payload.email = contact;
    return payload;
  }

  function submitFeedback(event) {
    if (event) event.preventDefault();
    if (!dom.feedbackForm || !dom.feedbackText || feedbackSending) return;
    clearFeedbackError();
    setFeedbackStatus('');
    var message = dom.feedbackText.value.trim();
    var contact = dom.feedbackContact ? dom.feedbackContact.value.trim() : '';

    if (!message) {
      showFeedbackError('请先写下你的意见或建议。');
      return;
    }
    if (message.length > FEEDBACK_MAX) {
      showFeedbackError('意见内容最多 ' + FEEDBACK_MAX + ' 字，请精简后再提交。');
      return;
    }

    // A filled honeypot means a bot; show a harmless success and skip the relay.
    if (dom.feedbackGotcha && dom.feedbackGotcha.value) {
      resetFeedbackFields();
      setFeedbackStatus('反馈已发送，感谢你的反馈。');
      return;
    }

    var endpoint = feedbackEndpoint();
    if (!endpoint || typeof window.fetch !== 'function') {
      showFeedbackError('反馈通道暂时不可用，请稍后再试。', false);
      return;
    }

    var payload = feedbackPayload(message, contact);
    setFeedbackSending(true);

    window
      .fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload)
      })
      .then(function (response) {
        return response
          .json()
          .catch(function () {
            return null;
          })
          .then(function (data) {
            if (!response.ok) {
              throw new Error('HTTP ' + response.status);
            }
            if (data && (data.ok === false || data.success === false || data.success === 'false')) {
              throw new Error('Rejected by feedback relay');
            }
            return data;
          });
      })
      .then(function () {
        setFeedbackSending(false);
        clearFeedbackError();
        resetFeedbackFields();
        setFeedbackStatus('反馈已发送，感谢你的反馈。');
        showToast('反馈已发送，感谢你的反馈');
      })
      .catch(function () {
        setFeedbackSending(false);
        setFeedbackStatus('');
        showFeedbackError('发送失败，请稍后重试；你的内容还在，可以直接再点一次提交。', false);
      });
  }

  function bindFeedback() {
    if (!dom.feedbackForm) return;
    dom.feedbackForm.addEventListener('submit', submitFeedback);
    if (dom.feedbackText) {
      dom.feedbackText.addEventListener('input', function () {
        clearFeedbackError();
        setFeedbackStatus('');
        updateFeedbackChars();
      });
    }
    if (dom.feedbackContact) {
      dom.feedbackContact.addEventListener('input', function () {
        clearFeedbackError();
        setFeedbackStatus('');
      });
    }
  }

  function showToast(message) {
    if (!dom.toastRegion) return;
    if (toastTimer) clearTimeout(toastTimer);
    if (toastRemoveTimer) clearTimeout(toastRemoveTimer);
    dom.toastRegion.innerHTML = '';
    var toast = document.createElement('div');
    toast.className = 'toast';
    var icon = document.createElement('span');
    icon.className = 'toast-icon';
    icon.innerHTML = ICON_CHECK;
    var text = document.createElement('span');
    text.textContent = message;
    toast.appendChild(icon);
    toast.appendChild(text);
    dom.toastRegion.appendChild(toast);

    window.requestAnimationFrame(function () {
      toast.classList.add('is-show');
    });
    toastTimer = setTimeout(function () {
      toast.classList.remove('is-show');
      toastRemoveTimer = setTimeout(function () {
        if (toast.parentNode === dom.toastRegion) dom.toastRegion.removeChild(toast);
      }, 350);
    }, 2800);
  }

  function updateSaveStatus() {
    if (demoMode) {
      dom.saveStatusText.textContent = '演示模式 · 刷新后重置';
      dom.saveStatus.classList.add('is-warning');
      return;
    }
    if (store.getStatus().persistent) {
      dom.saveStatusText.textContent = '数据保存在本机浏览器 · 刷新后仍在';
      dom.saveStatus.classList.remove('is-warning');
    } else {
      dom.saveStatusText.textContent = '当前仅保存在本页';
      dom.saveStatus.classList.add('is-warning');
    }
  }

  function openDeleteDialog(id) {
    var record = null;
    for (var i = 0; i < records.length; i++) {
      if (records[i].id === id) {
        record = records[i];
        break;
      }
    }
    if (!record) return;
    pendingDeleteId = id;
    var durations = Calc.durationsOf(record);
    dom.deleteDialogText.textContent =
      '将删除 ' +
      Time.formatMonthDay(record.start) +
      ' ' +
      Time.formatClock(record.start) +
      '–' +
      Time.formatClock(record.shutdown) +
      ' 的飞行记录（' +
      (recordKind(record) === 'sim' ? '模拟机' : '真机') +
      '，飞行 ' +
      Time.formatDurationLabel(durations.flightMinutes) +
      '）。删除后无法恢复，所有统计会立即更新。';
    if (typeof dom.deleteDialog.showModal === 'function') {
      dom.deleteDialog.showModal();
    }
  }

  function confirmDelete() {
    var id = pendingDeleteId;
    pendingDeleteId = null;
    if (dom.deleteDialog.open) dom.deleteDialog.close();
    if (!id) return;

    var wasEditing = editingId === id;
    var removed = store.remove(id);
    if (wasEditing) {
      editingId = null;
      applyEditingUI(false);
      resetFormToEmpty();
    }
    showToast(removed ? demoMessage('记录已删除') : '记录不存在');
  }

  function closeDeleteDialog() {
    pendingDeleteId = null;
    if (dom.deleteDialog.open) dom.deleteDialog.close();
  }

  /* ---------- Reward / support dialog ---------- */

  function updateRewardAmountUI() {
    dom.rewardAmountBtns.forEach(function (button) {
      var amount = Number(button.getAttribute('data-amount'));
      var active = amount === selectedRewardAmount;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    if (!dom.rewardPayNote) return;
    dom.rewardPayNote.textContent = rewardQrReady
      ? '已选 ¥' +
        selectedRewardAmount +
        ' · 请扫码支持，并在微信中确认或输入 ¥' +
        selectedRewardAmount +
        '。'
      : '已选 ¥' +
        selectedRewardAmount +
        ' · 微信赞赏码待作者配置；配置完成后即可扫码支持。';
  }

  function syncRewardQr() {
    var image = dom.rewardQr;
    var ready = Boolean(image && image.complete && image.naturalWidth > 0);
    rewardQrReady = ready;
    if (image) image.hidden = !ready;
    if (dom.rewardQrFallback) dom.rewardQrFallback.hidden = ready;
    updateRewardAmountUI();
  }

  function openRewardDialog() {
    if (!dom.rewardDialog) return;
    syncRewardQr();
    if (typeof dom.rewardDialog.showModal === 'function') {
      if (!dom.rewardDialog.open) dom.rewardDialog.showModal();
    } else if (dom.rewardDialog.setAttribute) {
      dom.rewardDialog.setAttribute('open', '');
    }
  }

  function closeRewardDialog() {
    if (dom.rewardDialog && dom.rewardDialog.open) dom.rewardDialog.close();
  }

  function bindReward() {
    if (dom.rewardOpen) dom.rewardOpen.addEventListener('click', openRewardDialog);
    if (dom.rewardClose) dom.rewardClose.addEventListener('click', closeRewardDialog);
    if (dom.rewardDone) dom.rewardDone.addEventListener('click', closeRewardDialog);
    dom.rewardAmountBtns.forEach(function (button) {
      button.addEventListener('click', function () {
        var amount = Number(button.getAttribute('data-amount'));
        if (!Number.isFinite(amount)) return;
        selectedRewardAmount = amount;
        updateRewardAmountUI();
      });
    });
    if (dom.rewardQr) {
      dom.rewardQr.addEventListener('load', syncRewardQr);
      dom.rewardQr.addEventListener('error', syncRewardQr);
      syncRewardQr();
    } else {
      updateRewardAmountUI();
    }
    if (dom.rewardDialog) {
      dom.rewardDialog.addEventListener('click', function (event) {
        if (event.target === dom.rewardDialog) closeRewardDialog();
      });
      dom.rewardDialog.addEventListener('close', function () {
        if (!dom.rewardOpen) return;
        try {
          dom.rewardOpen.focus();
        } catch (err) {
          // Focus restoration is a progressive enhancement.
        }
      });
    }
  }

  /* ---------- Scroll-linked UI ---------- */

  function updateScrollUI() {
    if (dom.header) dom.header.classList.toggle('is-scrolled', window.scrollY > 8);

    if (dom.heroValueRow && dom.statsDock) {
      // Show the live dock once the big 24h figure has scrolled up behind the
      // header, so the key number never disappears while reading the log.
      var valueRect = dom.heroValueRow.getBoundingClientRect();
      // The footer already carries the page's closing actions; hide the
      // floating dock once the footer comes into view so it never covers the
      // reward link.
      var footerRect = dom.siteFooter ? dom.siteFooter.getBoundingClientRect() : null;
      var footerInView = Boolean(footerRect && footerRect.top < window.innerHeight - 80);
      var showDock = valueRect.bottom < 160 && window.scrollY > 8 && !footerInView;
      dom.statsDock.classList.toggle('is-visible', showDock);
      dom.statsDock.setAttribute('aria-hidden', showDock ? 'false' : 'true');
      document.body.classList.toggle('has-dock', showDock);
    }

    // A reading line around the middle of the viewport decides which section
    // is "current". The form and records cards sit side by side on desktop, so
    // the reading line can intersect both; exactly one nav item is active at
    // any time. A recent click on a nav item wins while its section is still
    // under the reading line (and briefly during the smooth scroll).
    var now = nowMs();
    var readingLine = window.innerHeight * 0.55;
    var activeId = null;
    var hits = [];
    var intended = navIntent ? byId(navIntent) : null;

    // The very top of the page always belongs to the overview, even when a
    // tall viewport can fit the workspace below it.
    if (window.scrollY < 8) {
      activeId = 'overview';
      if (navIntent && now - navIntentAt > 700) navIntent = null;
    } else {
      dom.sections.forEach(function (section) {
        if (!section) return;
        var rect = section.getBoundingClientRect();
        if (rect.top <= readingLine && rect.bottom >= readingLine) hits.push(section);
      });

      if (navIntent && intended && (hits.indexOf(intended) !== -1 || now - navIntentAt < 700)) {
        activeId = navIntent;
      }
      if (!activeId && hits.length) {
        // Prefer the section you have scrolled deepest into; when the form and
        // records start at the same y (desktop), the first in DOM order wins.
        var bestHit = hits[0];
        var bestDelta = Infinity;
        hits.forEach(function (section) {
          var delta = Math.abs(section.getBoundingClientRect().top - readingLine);
          if (delta < bestDelta - 0.5) {
            bestDelta = delta;
            bestHit = section;
          }
        });
        activeId = bestHit.id;
      }
      if (!activeId) {
        // When the whole workspace has scrolled above the reading line (for
        // example while reading the feedback section or footer), no nav item
        // is "current"; otherwise choose the nearest section.
        var allAbove = dom.sections.every(function (section) {
          return !section || section.getBoundingClientRect().bottom < readingLine;
        });
        if (!allAbove) {
          var best = dom.sections[0];
          var bestDistance = Infinity;
          dom.sections.forEach(function (section) {
            if (!section) return;
            var rect = section.getBoundingClientRect();
            var distance = rect.top > readingLine ? rect.top - readingLine : readingLine - rect.bottom;
            if (distance < bestDistance) {
              bestDistance = distance;
              best = section;
            }
          });
          if (best) activeId = best.id;
        }
      }
      // Forget a stale click intent once its section has left the reading line.
      if (navIntent && now - navIntentAt >= 700 && (!intended || hits.indexOf(intended) === -1)) {
        navIntent = null;
      }
    }

    dom.navLinks.forEach(function (link) {
      var isActive = link.getAttribute('data-nav') === activeId;
      link.classList.toggle('is-active', isActive);
      if (isActive) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
  }

  function bindNavIntent() {
    document.addEventListener('click', function (event) {
      var link = event.target.closest ? event.target.closest('a[href^="#"]') : null;
      if (!link) return;
      var id = (link.getAttribute('href') || '').slice(1);
      if (id !== 'overview' && id !== 'new-log' && id !== 'records') return;
      navIntent = id;
      navIntentAt = nowMs();
      window.requestAnimationFrame(updateScrollUI);
    });
  }

  function requestScrollUI() {
    if (scrollRaf != null) return;
    scrollRaf = window.requestAnimationFrame(function () {
      scrollRaf = null;
      updateScrollUI();
    });
  }

  function publishPageMetrics() {
    try {
      document.documentElement.setAttribute(
        'data-page-height',
        String(Math.ceil(document.documentElement.scrollHeight))
      );
    } catch (err) {
      // Metrics are only consumed by the preview tooling.
    }
  }

  /* ---------- Clock ---------- */

  function tick(force) {
    var ts = nowMs();
    renderClock(ts);
    var minute = Time.floorMinute(ts);
    if (force || minute !== lastMinute) {
      refreshStats(ts);
    }
  }

  /* ---------- Arbitrary 24h explorer interactions ---------- */

  function clampAnyWindowStart(value) {
    var bounds = anyWindowBounds(anyDate);
    return Math.max(bounds.minStart, Math.min(bounds.maxStart, value));
  }

  function openAnyDate(ts) {
    anyDate = Time.startOfDay(ts);
    anyWindowStart = anyDate;
    anyView = 'five';
    calMonth = Time.startOfMonth(anyDate);
    hideChartTip();
    refreshStats(nowMs());
    requestScrollUI();
  }

  function backToAnyCalendar() {
    anyView = 'calendar';
    anyWindowStart = anyDate;
    hideChartTip();
    refreshStats(nowMs());
    requestScrollUI();
  }

  function stepAnyDay(delta) {
    anyDate = Time.addDays(anyDate, delta);
    anyWindowStart = anyDate;
    anyView = 'five';
    calMonth = Time.startOfMonth(anyDate);
    hideChartTip();
    refreshStats(nowMs());
    requestScrollUI();
  }

  function goAnyToday(showFive) {
    var today = Time.startOfDay(Time.floorMinute(nowMs()));
    anyDate = today;
    anyWindowStart = today;
    calMonth = Time.startOfMonth(today);
    anyView = showFive ? 'five' : 'calendar';
    hideChartTip();
    refreshStats(nowMs());
    requestScrollUI();
  }

  function previewAnyWindow() {
    var refNow = Time.floorMinute(nowMs());
    anyWindowStart = clampAnyWindowStart(anyWindowStart);
    var end = anyWindowStart + anySpanMs();
    var stat = Calc.windowStats(records, anyWindowStart, end);
    setHeroTop(stat, anyWindowStart, end, 'five', refNow);
    updateFrameUI(refNow);
    dom.dock24.textContent = dom.stat24.textContent;
  }

  function nudgeAnyWindow(minutes) {
    if (!isAnyView()) return;
    hideChartTip();
    anyWindowStart = clampAnyWindowStart(anyWindowStart + minutes * Time.MINUTE_MS);
    previewAnyWindow();
  }

  function bindAnyInteractions() {
    if (!dom.modeLive || !dom.modeAny || !dom.modeAny168 || !dom.windowFrame) return;

    dom.modeLive.addEventListener('click', function () {
      setView24('live');
    });
    dom.modeAny.addEventListener('click', function () {
      setView24('any');
    });
    dom.modeAny168.addEventListener('click', function () {
      setView24('any168');
    });

    dom.calPrev.addEventListener('click', function () {
      calMonth = shiftMonth(calMonth, -1);
      hideChartTip();
      refreshStats(nowMs());
    });
    dom.calNext.addEventListener('click', function () {
      calMonth = shiftMonth(calMonth, 1);
      hideChartTip();
      refreshStats(nowMs());
    });
    dom.calToday.addEventListener('click', function () {
      goAnyToday(false);
    });
    dom.calGrid.addEventListener('click', function (event) {
      var cell = event.target.closest ? event.target.closest('.v2-cal-cell') : null;
      if (!cell || cell.disabled) return;
      var ts = dateStartFromISO(cell.getAttribute('data-date'));
      if (ts != null) openAnyDate(ts);
    });
    dom.backToCalendar.addEventListener('click', backToAnyCalendar);
    dom.dayPrev.addEventListener('click', function () {
      stepAnyDay(-1);
    });
    dom.dayNext.addEventListener('click', function () {
      stepAnyDay(1);
    });
    dom.dayToday.addEventListener('click', function () {
      goAnyToday(true);
    });

    dom.windowFrame.addEventListener('pointerdown', function (event) {
      if (event.button != null && event.button !== 0) return;
      var trackRect = dom.stripTrack.getBoundingClientRect();
      if (!trackRect.width) return;
      event.preventDefault();
      hideChartTip();
      var bounds = anyWindowBounds(anyDate);
      anyDrag = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startWindowStart: anyWindowStart,
        minStart: bounds.minStart,
        maxStart: bounds.maxStart,
        span: bounds.stripEnd - bounds.stripStart,
        trackWidth: trackRect.width
      };
      dom.windowFrame.classList.add('is-dragging');
      try {
        dom.windowFrame.setPointerCapture(event.pointerId);
      } catch (err) {
        /* pointer capture is a progressive enhancement */
      }
    });

    dom.windowFrame.addEventListener('pointermove', function (event) {
      if (!anyDrag || anyDrag.pointerId !== event.pointerId) return;
      var dx = event.clientX - anyDrag.startX;
      var deltaMs = (dx / anyDrag.trackWidth) * anyDrag.span;
      var snapped = Math.round((anyDrag.startWindowStart + deltaMs) / Time.MINUTE_MS) * Time.MINUTE_MS;
      var next = Math.max(anyDrag.minStart, Math.min(anyDrag.maxStart, snapped));
      if (next !== anyWindowStart) {
        anyWindowStart = next;
        previewAnyWindow();
      }
    });

    function endAnyDrag(event) {
      if (!anyDrag) return;
      if (event && anyDrag.pointerId !== event.pointerId) return;
      var pointerId = anyDrag.pointerId;
      anyDrag = null;
      dom.windowFrame.classList.remove('is-dragging');
      try {
        dom.windowFrame.releasePointerCapture(pointerId);
      } catch (err) {
        /* ignore */
      }
    }
    dom.windowFrame.addEventListener('pointerup', endAnyDrag);
    dom.windowFrame.addEventListener('pointercancel', endAnyDrag);
    dom.windowFrame.addEventListener('lostpointercapture', function () {
      if (anyDrag) {
        anyDrag = null;
        dom.windowFrame.classList.remove('is-dragging');
      }
    });

    dom.windowFrame.addEventListener('keydown', function (event) {
      var bounds = anyWindowBounds(anyDate);
      var step = event.shiftKey ? 15 * Time.MINUTE_MS : Time.MINUTE_MS;
      var next = anyWindowStart;
      if (event.key === 'ArrowLeft') next -= step;
      else if (event.key === 'ArrowRight') next += step;
      else if (event.key === 'PageUp') next -= Time.HOUR_MS;
      else if (event.key === 'PageDown') next += Time.HOUR_MS;
      else if (event.key === 'Home') next = bounds.minStart;
      else if (event.key === 'End') next = bounds.maxStart;
      else return;
      event.preventDefault();
      anyWindowStart = Math.max(bounds.minStart, Math.min(bounds.maxStart, next));
      previewAnyWindow();
    });

    bindWindowNudges();
  }

  function bindWindowNudges() {
    if (!dom.windowTools) return;
    var buttons = Array.prototype.slice.call(dom.windowTools.querySelectorAll('.window-nudge'));
    buttons.forEach(function (button) {
      var step = Number(button.getAttribute('data-nudge')) || 0;
      if (!step) return;
      var holdDelay = null;
      var repeatTimer = null;

      function stopHold() {
        if (holdDelay) {
          clearTimeout(holdDelay);
          holdDelay = null;
        }
        if (repeatTimer) {
          clearInterval(repeatTimer);
          repeatTimer = null;
        }
      }

      // Pointer interaction applies the first step on pointerdown and repeats
      // while held; the click that follows a pointer sequence is ignored.
      // Keyboard / assistive activation arrives as a click with detail === 0.
      button.addEventListener('click', function (event) {
        event.preventDefault();
        if (event.detail === 0) nudgeAnyWindow(step);
      });

      button.addEventListener('pointerdown', function (event) {
        if (event.button != null && event.button !== 0) return;
        if (holdDelay || repeatTimer) return;
        nudgeAnyWindow(step);
        try {
          button.setPointerCapture(event.pointerId);
        } catch (err) {
          // Pointer capture is a progressive enhancement.
        }
        holdDelay = setTimeout(function () {
          holdDelay = null;
          repeatTimer = setInterval(function () {
            nudgeAnyWindow(step);
          }, 70);
        }, 380);
      });

      button.addEventListener('pointerup', stopHold);
      button.addEventListener('pointercancel', stopHold);
      button.addEventListener('lostpointercapture', stopHold);
    });
  }

  function bindFormTypeTabs() {
    if (!dom.tabReal || !dom.tabSim) return;
    dom.tabReal.addEventListener('click', function () {
      setFormType('real');
    });
    dom.tabSim.addEventListener('click', function () {
      setFormType('sim');
    });
    function onKey(event) {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      var next = formType === 'real' ? 'sim' : 'real';
      setFormType(next);
      (next === 'sim' ? dom.tabSim : dom.tabReal).focus();
    }
    dom.tabReal.addEventListener('keydown', onKey);
    dom.tabSim.addEventListener('keydown', onKey);
  }

  /* ---------- Event wiring ---------- */

  function bindEvents() {
    FIELDS.forEach(function (field) {
      var els = fieldEls[field.key];

      els.time.addEventListener('input', refreshForm);
      els.time.addEventListener('blur', function () {
        var normalized = Time.normalizeTime(els.time.value);
        if (normalized) els.time.value = normalized;
        refreshForm();
      });

      els.date.addEventListener('input', refreshForm);
      els.date.addEventListener('blur', function () {
        if (els.date.value.trim()) {
          var normalized = Time.normalizeDate(els.date.value, nowMs());
          if (normalized) els.date.value = normalized;
        }
        refreshForm();
      });

      els.pickerBtn.addEventListener('click', function () {
        openDatePicker(field.key);
      });

      els.picker.addEventListener('change', function () {
        if (els.picker.value) {
          els.date.value = els.picker.value;
          refreshForm();
        }
      });
    });

    dom.form.addEventListener('submit', function (event) {
      event.preventDefault();
      saveEntry();
    });

    if (dom.rolloverApply) dom.rolloverApply.addEventListener('click', applyRolloverAndSave);
    if (dom.rolloverDismiss) dom.rolloverDismiss.addEventListener('click', dismissRollover);

    dom.form.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && editingId) {
        event.preventDefault();
        cancelEdit();
      }
    });

    dom.formSecondary.addEventListener('click', function () {
      if (editingId) cancelEdit();
      else {
        resetFormToEmpty();
        refreshForm();
      }
    });

    dom.recordsList.addEventListener('click', function (event) {
      var button = event.target.closest ? event.target.closest('[data-action]') : null;
      if (!button) return;
      var row = button.closest('.record');
      if (!row) return;
      var id = row.getAttribute('data-id');
      var action = button.getAttribute('data-action');
      if (action === 'edit') startEdit(id);
      else if (action === 'delete') openDeleteDialog(id);
    });

    dom.deleteCancel.addEventListener('click', closeDeleteDialog);
    dom.deleteConfirm.addEventListener('click', confirmDelete);
    dom.deleteDialog.addEventListener('close', function () {
      pendingDeleteId = null;
    });
    dom.deleteDialog.addEventListener('click', function (event) {
      if (event.target === dom.deleteDialog) closeDeleteDialog();
    });

window.addEventListener('scroll', function () {
  if (activeTipSeg) hideChartTip();
  hideMonthDayTip();
  requestScrollUI();
}, { passive: true });
window.addEventListener('resize', function () {
  hideChartTip();
  hideMonthDayTip();
  requestScrollUI();
  publishPageMetrics();
    });
    window.addEventListener('load', function () {
      publishPageMetrics();
      requestScrollUI();
    });
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) tick(true);
    });
    window.addEventListener('focus', function () {
      tick(false);
    });

bindWeekInteractions();
bindMonthInteractions();
bindMonthDayInteractions();
bindSegmentTooltips();
    bindAnyInteractions();
    bindFormTypeTabs();
    bindNavIntent();
    bindFeedback();
    bindReward();

    store.subscribe(function (event) {
      records = event.records;
      updateSaveStatus();
      refreshStats(nowMs());
      renderRecords();
    });

    window.setInterval(function () {
      tick(false);
    }, 1000);
  }

  /* ---------- Boot ---------- */

  function boot() {
    var tz = Time.timezoneName();
    dom.tzLabel.textContent = tz ? '本机时区 ' + tz : '本机时间';
    dom.demoChip.hidden = !demoMode;
    if (dom.emptyDemoLink) dom.emptyDemoLink.hidden = demoMode;
    document.documentElement.setAttribute('data-mode', demoMode ? 'demo' : 'live');

    updateSaveStatus();

    if (demoPrefill) {
      writeForm(Demo.createDemoFormInput());
    } else {
      resetFormToEmpty();
    }

    bindEvents();

    renderClock(nowMs());
    refreshStats(nowMs());
    renderRecords();
    refreshForm();
    updateWeekState();
    updateMonthState();
    updateFeedbackChars();
    updateScrollUI();

    window.requestAnimationFrame(function () {
      publishPageMetrics();
      updateScrollUI();
    });
    setTimeout(publishPageMetrics, 500);
    setTimeout(publishPageMetrics, 1500);

    window.SkyLog.app = {
      store: store,
      demoMode: demoMode,
      feedback: {
        endpoint: feedbackEndpoint
      },
      refresh: function () {
        records = store.getRecords();
        refreshStats(nowMs());
        renderRecords();
      }
    };
  }

  boot();
})();
