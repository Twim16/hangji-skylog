/*!
 * SkyLog · pure aggregation engine
 *
 * Definitions:
 *  - 空中时间 (air time)    = 落地 − 起飞
 *  - 飞行时间 (flight time) = 关车 − 开车
 *  - Rolling windows are anchored to the current minute: [now − window, now].
 *  - A record contributes the overlap between its flight interval
 *    [start, shutdown] and the window. Flights crossing a window edge are
 *    clipped, never counted twice or dropped entirely.
 *  - The month total is a calendar-month window: [1st 00:00, now].
 *  - Rolling windows (24h / 168h / month) end at "now", so future parts of a
 *    prefilled record are not counted until they happen. An explicit window
 *    (e.g. the arbitrary 24h view) counts the full overlap with its range.
 *  - Records have a kind: real (default) or sim. Flight time is split into
 *    realMinutes + simMinutes. Only complete real records have air time.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./time.js'));
  } else {
    root.SkyLog = root.SkyLog || {};
    root.SkyLog.Calc = factory(root.SkyLog.Time);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Time) {
  'use strict';

  var M = Time.MINUTE_MS;
  var D = Time.DAY_MS;
  var W = Time.WEEK_MS;

  function overlapMs(aStart, aEnd, bStart, bEnd) {
    var start = Math.max(aStart, bStart);
    var end = Math.min(aEnd, bEnd);
    return end > start ? end - start : 0;
  }

  function kindOf(entry) {
    return entry && entry.kind === 'sim' ? 'sim' : 'real';
  }

  function hasAir(entry) {
    return Boolean(
      kindOf(entry) === 'real' &&
        Number.isFinite(entry.takeoff) &&
        Number.isFinite(entry.landing)
    );
  }

  function isUsable(entry) {
    if (!entry || !Number.isFinite(entry.start) || !Number.isFinite(entry.shutdown)) return false;
    if (entry.shutdown <= entry.start) return false;
    if (kindOf(entry) === 'sim') return true;

    var hasTakeoff = Number.isFinite(entry.takeoff);
    var hasLanding = Number.isFinite(entry.landing);
    if (hasTakeoff !== hasLanding) return false;
    if (!hasTakeoff) return true;
    return (
      entry.start <= entry.takeoff &&
      entry.takeoff <= entry.landing &&
      entry.landing <= entry.shutdown
    );
  }

  /**
   * Find the first usable record whose flight interval [start, shutdown]
   * overlaps the candidate [start, end]. Touching boundaries (end === start)
   * are not an overlap. `ignoreId` excludes the record currently being edited.
   * Real and simulator flights both occupy the pilot's time, so they conflict
   * with each other as well.
   */
  function findOverlap(entries, start, end, ignoreId) {
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
    var list = Array.isArray(entries) ? entries : [];
    var match = null;
    for (var i = 0; i < list.length; i++) {
      var entry = list[i];
      if (!isUsable(entry)) continue;
      if (ignoreId != null && entry.id === ignoreId) continue;
      if (entry.start < end && entry.shutdown > start) {
        if (
          !match ||
          entry.start < match.start ||
          (entry.start === match.start && entry.shutdown < match.shutdown)
        ) {
          match = entry;
        }
      }
    }
    return match;
  }

  /** Durations of a single record, in whole minutes. */
  function durationsOf(entry) {
    var air = hasAir(entry) ? Math.round((entry.landing - entry.takeoff) / M) : 0;
    return {
      airMinutes: air,
      flightMinutes: Math.round((entry.shutdown - entry.start) / M)
    };
  }

  /**
   * Aggregate the intersection of every record's flight/air interval with
   * [start, end]. Returns minutes rounded at the end, plus clipped flight
   * segments (used by the 24h timeline).
   */
  function windowStats(entries, start, end) {
    var realMs = 0;
    var simMs = 0;
    var airMs = 0;
    var count = 0;
    var segments = [];
    var list = Array.isArray(entries) ? entries : [];

    for (var i = 0; i < list.length; i++) {
      var entry = list[i];
      if (!isUsable(entry)) continue;

      var flightOverlap = overlapMs(entry.start, entry.shutdown, start, end);
      var kind = kindOf(entry);
      var airOverlap = hasAir(entry) ? overlapMs(entry.takeoff, entry.landing, start, end) : 0;

      if (flightOverlap > 0) {
        count += 1;
        if (kind === 'sim') simMs += flightOverlap;
        else realMs += flightOverlap;
        segments.push({
          id: entry.id,
          start: Math.max(entry.start, start),
          end: Math.min(entry.shutdown, end),
          minutes: Math.round(flightOverlap / M),
          kind: kind
        });
      }
      airMs += airOverlap;
    }

    segments.sort(function (a, b) {
      return a.start - b.start;
    });

    return {
      start: start,
      end: end,
      flightMinutes: Math.round((realMs + simMs) / M),
      realMinutes: Math.round(realMs / M),
      simMinutes: Math.round(simMs / M),
      airMinutes: Math.round(airMs / M),
      count: count,
      segments: segments
    };
  }

  /**
   * The last seven calendar days, ending with today. Unlike the rolling
   * 168-hour view these buckets start at local midnight; today's bucket is
   * clipped at `now` so future plans are never counted in this live view.
   * Used by the "7 个日历日" mode of the 168H card.
   */
  function calendarWeekStats(entries, nowMinute) {
    var todayStart = Time.startOfDay(nowMinute);
    var start = Time.addDays(todayStart, -6);
    var window = windowStats(entries, start, nowMinute);
    var buckets = [];

    for (var i = 0; i < 7; i++) {
      var dayStart = Time.addDays(start, i);
      var dayEnd = Time.addDays(dayStart, 1);
      var effectiveEnd = Math.min(dayEnd, nowMinute);
      var dStats =
        effectiveEnd > dayStart
          ? windowStats(entries, dayStart, effectiveEnd)
          : { flightMinutes: 0, realMinutes: 0, simMinutes: 0, airMinutes: 0, count: 0, segments: [] };
      buckets.push({
        start: dayStart,
        end: dayEnd,
        effectiveEnd: effectiveEnd,
        flightMinutes: dStats.flightMinutes,
        realMinutes: dStats.realMinutes,
        simMinutes: dStats.simMinutes,
        airMinutes: dStats.airMinutes,
        count: dStats.count,
        segments: dStats.segments,
        isToday: dayStart === todayStart
      });
    }

    return {
      start: start,
      end: nowMinute,
      todayStart: todayStart,
      window: window,
      buckets: buckets
    };
  }

  /**
   * Compute every live figure the dashboard shows for a given moment.
   * `now` is floored to the current minute so the UI updates once per minute
   * and all boundaries stay deterministic.
   */
  function computeStats(entries, now) {
    var nowActual = now == null ? Date.now() : now;
    var nowMinute = Time.floorMinute(nowActual);
    var start24 = nowMinute - D;
    var start168 = nowMinute - W;
    var monthStart = Time.startOfMonth(nowMinute);

    var window24 = windowStats(entries, start24, nowMinute);
    var window168 = windowStats(entries, start168, nowMinute);
    var month = windowStats(entries, monthStart, nowMinute);

    // Seven adjacent 24-hour buckets inside the rolling 168-hour window.
    // The final bucket is exactly the last 24 hours.
    var buckets = [];
    for (var i = 0; i < 7; i++) {
      var bStart = nowMinute - (7 - i) * D;
      var bEnd = nowMinute - (6 - i) * D;
      var bStats = windowStats(entries, bStart, bEnd);
      buckets.push({
        start: bStart,
        end: bEnd,
        flightMinutes: bStats.flightMinutes,
        realMinutes: bStats.realMinutes,
        simMinutes: bStats.simMinutes,
        airMinutes: bStats.airMinutes,
        count: bStats.count,
        // Clipped flight segments for the 7-row detail view. Each segment is
        // bounded by the bucket, so a flight crossing midnight-bucket edges is
        // split into one segment per visible bucket.
        segments: bStats.segments
      });
    }

    // Per-day flight totals for the current month strip.
    var monthDays = [];
    var todayStart = Time.startOfDay(nowMinute);
    var countDays = Time.daysInMonth(nowMinute);
    for (var day = 1; day <= countDays; day++) {
      var date = new Date(nowMinute);
      var dayStart = Time.makeLocalDate(date.getFullYear(), date.getMonth() + 1, day, 0, 0, 0, 0);
      var dayEnd = Time.addDays(dayStart, 1);
      var isFuture = dayStart > nowMinute;
      var clippedEnd = Math.min(dayEnd, nowMinute);
      var dStats = isFuture || dayStart >= clippedEnd
        ? { flightMinutes: 0, realMinutes: 0, simMinutes: 0, airMinutes: 0, count: 0 }
        : windowStats(entries, dayStart, clippedEnd);
      monthDays.push({
        day: day,
        start: dayStart,
        end: dayEnd,
        flightMinutes: dStats.flightMinutes,
        realMinutes: dStats.realMinutes,
        simMinutes: dStats.simMinutes,
        airMinutes: dStats.airMinutes,
        count: dStats.count,
        isToday: dayStart === todayStart,
        isFuture: isFuture
      });
    }

    var calendarWeek = calendarWeekStats(entries, nowMinute);

    return {
      now: nowMinute,
      nowActual: nowActual,
      window24: window24,
      window168: window168,
      month: month,
      monthStart: monthStart,
      buckets: buckets,
      monthDays: monthDays,
      calendarWeek: calendarWeek
    };
  }

  return {
    overlapMs: overlapMs,
    kindOf: kindOf,
    hasAir: hasAir,
    durationsOf: durationsOf,
    isUsable: isUsable,
    findOverlap: findOverlap,
    windowStats: windowStats,
    calendarWeekStats: calendarWeekStats,
    computeStats: computeStats
  };
});
