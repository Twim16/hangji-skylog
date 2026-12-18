/*!
 * SkyLog · time utilities
 * All dates and times are interpreted in the device's local timezone.
 * Works in the browser (window.SkyLog.Time) and in Node (module.exports).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SkyLog = root.SkyLog || {};
    root.SkyLog.Time = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var MINUTE_MS = 60 * 1000;
  var HOUR_MS = 60 * MINUTE_MS;
  var DAY_MS = 24 * HOUR_MS;
  var WEEK_MS = 7 * DAY_MS;

  var WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

  function pad2(value) {
    var n = Math.floor(Math.abs(Number(value) || 0));
    return n < 10 ? '0' + n : String(n);
  }

  function floorMinute(ts) {
    return Math.floor(ts / MINUTE_MS) * MINUTE_MS;
  }

  function startOfDay(ts) {
    var d = new Date(ts);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0).getTime();
  }

  function startOfMonth(ts) {
    var d = new Date(ts);
    return new Date(d.getFullYear(), d.getMonth(), 1, 0, 0, 0, 0).getTime();
  }

  function addDays(ts, days) {
    var d = new Date(ts);
    d.setDate(d.getDate() + days);
    return d.getTime();
  }

  function daysInMonth(ts) {
    var d = new Date(ts);
    return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  }

  function toDateParts(ts) {
    var d = new Date(ts);
    return { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() };
  }

  function validateDateParts(year, month, day) {
    if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
    if (year < 1900 || year > 2999) return false;
    if (month < 1 || month > 12) return false;
    var max = daysInMonth(new Date(year, month - 1, 1).getTime());
    return day >= 1 && day <= max;
  }

  function makeLocalDate(year, month, day, hour, minute, second, ms) {
    var d = new Date(year, month - 1, day, hour || 0, minute || 0, second || 0, ms || 0);
    return d.getTime();
  }

  /* ---------- parsing ---------- */

  function normalizeDigits(text) {
    return String(text == null ? '' : text)
      .replace(/[０-９]/g, function (ch) {
        return String.fromCharCode(ch.charCodeAt(0) - 0xfee0);
      })
      .trim();
  }

  /**
   * Accepts 24-hour time as HH:MM, H:MM, HHMM, HMM, HH, H (full-width digits ok).
   * Returns { hour, minute, minutes } or null.
   */
  function parseTime(raw) {
    var text = normalizeDigits(raw).replace(/[：．.]/g, ':').replace(/\s+/g, '');
    if (!text) return null;

    var hour;
    var minute;
    var match = text.match(/^(\d{1,2}):(\d{1,2})$/);
    if (match) {
      hour = Number(match[1]);
      minute = Number(match[2]);
    } else if (/^\d{1,2}$/.test(text)) {
      hour = Number(text);
      minute = 0;
    } else if (/^\d{3}$/.test(text)) {
      hour = Number(text.slice(0, 1));
      minute = Number(text.slice(1));
    } else if (/^\d{4}$/.test(text)) {
      hour = Number(text.slice(0, 2));
      minute = Number(text.slice(2));
    } else {
      return null;
    }

    if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
    return { hour: hour, minute: minute, minutes: hour * 60 + minute };
  }

  function normalizeTime(raw) {
    var parsed = parseTime(raw);
    if (!parsed) return null;
    return pad2(parsed.hour) + ':' + pad2(parsed.minute);
  }

  /**
   * Accepts YYYY-MM-DD, YYYY/M/D, YYYY.M.D, YYYYMMDD, M-D, M/D and MMDD.
   * A missing year defaults to the year of `now`.
   * Returns { year, month, day } or null. Blank returns null.
   */
  function parseDate(raw, now) {
    var text = normalizeDigits(raw);
    if (!text) return null;
    text = text
      .replace(/年/g, '-')
      .replace(/月/g, '-')
      .replace(/日/g, '')
      .replace(/[\/.]/g, '-')
      .replace(/\s+/g, '')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');

    var ref = new Date(now == null ? Date.now() : now);
    var currentYear = ref.getFullYear();
    var year;
    var month;
    var day;

    var match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (match) {
      year = Number(match[1]);
      month = Number(match[2]);
      day = Number(match[3]);
    } else {
      match = text.match(/^(\d{1,2})-(\d{1,2})$/);
      if (match) {
        year = currentYear;
        month = Number(match[1]);
        day = Number(match[2]);
      } else if (/^\d{8}$/.test(text)) {
        year = Number(text.slice(0, 4));
        month = Number(text.slice(4, 6));
        day = Number(text.slice(6, 8));
      } else if (/^\d{4}$/.test(text)) {
        year = currentYear;
        month = Number(text.slice(0, 2));
        day = Number(text.slice(2, 4));
      } else {
        return null;
      }
    }

    if (!validateDateParts(year, month, day)) return null;
    return { year: year, month: month, day: day };
  }

  function normalizeDate(raw, now) {
    var parts = parseDate(raw, now);
    if (!parts) return null;
    return parts.year + '-' + pad2(parts.month) + '-' + pad2(parts.day);
  }

  function buildDateTime(dateParts, timeParts) {
    return makeLocalDate(dateParts.year, dateParts.month, dateParts.day, timeParts.hour, timeParts.minute, 0, 0);
  }

  /* ---------- formatting ---------- */

  function weekdayCN(ts) {
    return WEEKDAYS[new Date(ts).getDay()];
  }

  function formatClock(ts, withSeconds) {
    var d = new Date(ts);
    var text = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    if (withSeconds) text += ':' + pad2(d.getSeconds());
    return text;
  }

  function formatDateISO(ts) {
    var d = new Date(ts);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function formatDateSlash(ts) {
    var d = new Date(ts);
    return d.getFullYear() + '.' + pad2(d.getMonth() + 1) + '.' + pad2(d.getDate());
  }

  function formatHeaderDate(ts) {
    return formatDateSlash(ts) + ' · ' + weekdayCN(ts);
  }

  /** "12.15 15:54", including the year only when it differs from the reference year. */
  function formatStamp(ts, referenceNow) {
    var d = new Date(ts);
    var refYear = new Date(referenceNow == null ? Date.now() : referenceNow).getFullYear();
    var prefix = d.getFullYear() === refYear ? '' : d.getFullYear() + '.';
    return prefix + pad2(d.getMonth() + 1) + '.' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  /** Date column for a log row: { day: "16", meta: "12月 · 周三" }. */
  function formatDateBlock(ts, now) {
    var d = new Date(ts);
    var refYear = new Date(now == null ? Date.now() : now).getFullYear();
    var meta = '';
    if (d.getFullYear() !== refYear) meta += d.getFullYear() + '年';
    meta += d.getMonth() + 1 + '月 · ' + weekdayCN(ts);
    return { day: pad2(d.getDate()), meta: meta };
  }

  function formatMonthLabel(ts) {
    return new Date(ts).getMonth() + 1 + '月';
  }

  function formatMonthDay(ts) {
    var d = new Date(ts);
    return d.getMonth() + 1 + '月' + d.getDate() + '日';
  }

  function formatMonthDayDot(ts) {
    var d = new Date(ts);
    return pad2(d.getMonth() + 1) + '.' + pad2(d.getDate());
  }

  /** { text: "04:35", hours: 4, minutes: 35, totalMinutes: 275 } */
  function formatHM(totalMinutes) {
    var safe = Math.max(0, Math.round(Number(totalMinutes) || 0));
    var hours = Math.floor(safe / 60);
    var minutes = safe % 60;
    return {
      text: pad2(hours) + ':' + pad2(minutes),
      hours: hours,
      minutes: minutes,
      totalMinutes: safe
    };
  }

  /**
   * Human readable duration, used for aria-labels and tooltips.
   * e.g. 275 -> "4 小时 35 分钟", 120 -> "2 小时", 45 -> "45 分钟".
   */
  function formatDurationLabel(totalMinutes) {
    var safe = Math.max(0, Math.round(Number(totalMinutes) || 0));
    var hours = Math.floor(safe / 60);
    var minutes = safe % 60;
    if (hours > 0 && minutes > 0) return hours + ' 小时 ' + minutes + ' 分钟';
    if (hours > 0) return hours + ' 小时';
    return minutes + ' 分钟';
  }

  function timezoneName() {
    try {
      var tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      return tz || '';
    } catch (err) {
      return '';
    }
  }

  return {
    MINUTE_MS: MINUTE_MS,
    HOUR_MS: HOUR_MS,
    DAY_MS: DAY_MS,
    WEEK_MS: WEEK_MS,
    pad2: pad2,
    floorMinute: floorMinute,
    startOfDay: startOfDay,
    startOfMonth: startOfMonth,
    addDays: addDays,
    daysInMonth: daysInMonth,
    toDateParts: toDateParts,
    validateDateParts: validateDateParts,
    makeLocalDate: makeLocalDate,
    parseTime: parseTime,
    normalizeTime: normalizeTime,
    parseDate: parseDate,
    normalizeDate: normalizeDate,
    buildDateTime: buildDateTime,
    weekdayCN: weekdayCN,
    formatClock: formatClock,
    formatDateISO: formatDateISO,
    formatDateSlash: formatDateSlash,
    formatHeaderDate: formatHeaderDate,
    formatStamp: formatStamp,
    formatDateBlock: formatDateBlock,
    formatMonthLabel: formatMonthLabel,
    formatMonthDay: formatMonthDay,
    formatMonthDayDot: formatMonthDayDot,
    formatHM: formatHM,
    formatDurationLabel: formatDurationLabel,
    timezoneName: timezoneName
  };
});
