/*!
 * SkyLog · entry parsing & validation
 * Turns raw form inputs into concrete timestamps and durations.
 *
 * Record kinds:
 *  - real: 开车 + 关车 are required. 起飞 / 落地 are an optional pair; both must
 *    be filled, or neither. A real record without the air pair stores only the
 *    flight time (no air time is calculated).
 *  - sim:  only 开车 + 关车; all elapsed time counts as flight time and no air
 *    time is calculated. Air inputs are ignored.
 *
 * Time rules:
 *  - A blank date means "today" (the day the entry is being made).
 *  - By default all events must be in chronological order: 开车 ≤ 起飞 ≤ 落地
 *    ≤ 关车. A blank-dated event earlier than the previous event is an error
 *    (the user is told to fill the next day's date for a cross-midnight
 *    flight). This prevents an accidental out-of-order entry from silently
 *    becoming a next-day record.
 *  - The explicit `allowRollover: true` option restores the old auto-roll
 *    behaviour and is only used by the UI after the user confirms an
 *    overnight sequence via the "按次日顺延并保存" action.
 *  - Explicit dates are never changed; ordering errors are reported instead.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./time.js'));
  } else {
    root.SkyLog = root.SkyLog || {};
    root.SkyLog.Entry = factory(root.SkyLog.Time);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Time) {
  'use strict';

  var FIELDS = [
    { key: 'start', label: '开车', short: '开车' },
    { key: 'takeoff', label: '起飞', short: '起飞' },
    { key: 'landing', label: '落地', short: '落地' },
    { key: 'shutdown', label: '关车', short: '关车' }
  ];
  var AIR_KEYS = ['takeoff', 'landing'];
  var REQUIRED_KEYS = ['start', 'shutdown'];
  var FIELD_BY_KEY = {};
  FIELDS.forEach(function (field) {
    FIELD_BY_KEY[field.key] = field;
  });

  function fail(fieldKey, part, message) {
    return {
      ok: false,
      error: { field: fieldKey, part: part, message: message },
      events: null,
      durations: null,
      adjusted: []
    };
  }

  function rawOf(input, key) {
    return (input && input[key]) || {};
  }

  function textOf(raw, key) {
    return typeof raw[key] === 'string' ? raw[key].trim() : '';
  }

  function hasAnyValue(raw) {
    return Boolean(textOf(raw, 'time') || textOf(raw, 'date'));
  }

  function validateCommon(raw, key, nowTs) {
    var field = FIELD_BY_KEY[key];
    var timeText = textOf(raw, 'time');
    var dateText = textOf(raw, 'date');

    if (!timeText) {
      return { ok: false, error: { field: key, part: 'time', message: '请填写' + field.label + '时间。' } };
    }
    var time = Time.parseTime(timeText);
    if (!time) {
      return {
        ok: false,
        error: {
          field: key,
          part: 'time',
          message: field.label + '时间格式不正确，请使用 24 小时制，例如 09:30。'
        }
      };
    }
    var dateParts = null;
    if (dateText) {
      dateParts = Time.parseDate(dateText, nowTs);
      if (!dateParts) {
        return {
          ok: false,
          error: {
            field: key,
            part: 'date',
            message: field.label + '日期格式不正确，请使用 YYYY-MM-DD，或留空使用今天。'
          }
        };
      }
    }
    return { ok: true, time: time, dateParts: dateParts };
  }

  function fieldError(fieldKey, part, message) {
    return fail(fieldKey, part, message);
  }

  /**
   * @param {Object} input   { start: {time, date}, takeoff: {...}, landing: {...}, shutdown: {...} }
   * @param {number} now     timestamp used to resolve "today"
   * @param {Object} options { mode: 'real' | 'sim', allowRollover?: boolean }
   */
  function parseEntryInput(input, now, options) {
    var nowTs = now == null ? Date.now() : now;
    var mode = options && options.mode === 'sim' ? 'sim' : 'real';
    var allowRollover = Boolean(options && options.allowRollover);
    var today = Time.startOfDay(nowTs);

    var startRaw = rawOf(input, 'start');
    var shutdownRaw = rawOf(input, 'shutdown');
    var takeoffRaw = rawOf(input, 'takeoff');
    var landingRaw = rawOf(input, 'landing');

    var startCheck = validateCommon(startRaw, 'start', nowTs);
    if (!startCheck.ok) return fieldError(startCheck.error.field, startCheck.error.part, startCheck.error.message);

    var shutdownCheck = validateCommon(shutdownRaw, 'shutdown', nowTs);
    if (!shutdownCheck.ok) return fieldError(shutdownCheck.error.field, shutdownCheck.error.part, shutdownCheck.error.message);

    var airAttempted = false;
    var takeoffCheck = null;
    var landingCheck = null;

    if (mode === 'real') {
      airAttempted = hasAnyValue(takeoffRaw) || hasAnyValue(landingRaw);
      if (airAttempted) {
        var takeoffHasValue = hasAnyValue(takeoffRaw);
        var landingHasValue = hasAnyValue(landingRaw);

        if (takeoffHasValue && !textOf(takeoffRaw, 'time')) {
          return fieldError('takeoff', 'time', '请填写起飞时间。');
        }
        if (landingHasValue && !textOf(landingRaw, 'time')) {
          return fieldError('landing', 'time', '请填写落地时间。');
        }
        if (!takeoffHasValue) {
          return fieldError('takeoff', 'time', '起飞与落地需成对填写，请填写起飞时间。');
        }
        if (!landingHasValue) {
          return fieldError('landing', 'time', '起飞与落地需成对填写，请填写落地时间。');
        }

        takeoffCheck = validateCommon(takeoffRaw, 'takeoff', nowTs);
        if (!takeoffCheck.ok) {
          return fieldError(takeoffCheck.error.field, takeoffCheck.error.part, takeoffCheck.error.message);
        }
        landingCheck = validateCommon(landingRaw, 'landing', nowTs);
        if (!landingCheck.ok) {
          return fieldError(landingCheck.error.field, landingCheck.error.part, landingCheck.error.message);
        }
      }
    }

    // Resolve present events in chronological order. Blank dates default to
    // today and are rejected when they fall before the previous event, unless
    // the caller explicitly allows rollover (used after a confirmed
    // cross-midnight prompt in the UI).
    var ordered = [{ key: 'start', check: startCheck }];
    if (airAttempted) {
      ordered.push({ key: 'takeoff', check: takeoffCheck });
      ordered.push({ key: 'landing', check: landingCheck });
    }
    ordered.push({ key: 'shutdown', check: shutdownCheck });

    var events = [];
    var adjusted = [];
    var prev = null;
    var prevLabel = '';
    var prevExplicit = false;

    for (var i = 0; i < ordered.length; i++) {
      var item = ordered[i];
      var field = FIELD_BY_KEY[item.key];
      var at;
      var autoAdjusted = false;

      if (item.check.dateParts) {
        at = Time.buildDateTime(item.check.dateParts, item.check.time);
      } else {
        at = today + item.check.time.minutes * Time.MINUTE_MS;
        if (prev !== null && at < prev) {
          if (!allowRollover) {
            var orderHint =
              !item.check.dateParts && !prevExplicit
                ? '；如为跨午夜，请填写次日日期。'
                : '，请检查日期与时间顺序。';
            return fieldError(
              item.key,
              'time',
              field.label + '时间不能早于' + prevLabel + '时间' + orderHint
            );
          }
          var prevDay = Time.startOfDay(prev);
          var candidate = prevDay + item.check.time.minutes * Time.MINUTE_MS;
          if (candidate < prev) candidate = Time.addDays(candidate, 1);
          at = candidate;
          autoAdjusted = true;
        }
      }

      if (prev !== null && at < prev) {
        return fieldError(
          item.key,
          'time',
          field.label + '时间不能早于' + prevLabel + '时间，请检查日期与时间顺序。'
        );
      }

      events.push({
        key: item.key,
        label: field.label,
        at: at,
        time: item.check.time,
        dateExplicit: Boolean(item.check.dateParts),
        autoAdjusted: autoAdjusted
      });

      if (autoAdjusted) {
        var eventDay = Time.startOfDay(at);
        adjusted.push({
          key: item.key,
          label: field.label,
          at: at,
          dateText: Time.formatDateISO(at),
          nextDay: eventDay === Time.addDays(today, 1)
        });
      }

      prev = at;
      prevLabel = field.label;
      prevExplicit = Boolean(item.check.dateParts);
    }

    var startEvent = events[0];
    var shutdownEvent = events[events.length - 1];
    var flightMinutes = Math.round((shutdownEvent.at - startEvent.at) / Time.MINUTE_MS);
    if (flightMinutes <= 0) {
      return fieldError('shutdown', 'time', '飞行时间需大于 0，请检查开关车时间。');
    }

    var airMinutes = 0;
    var airRecorded = false;
    if (mode === 'real' && airAttempted) {
      var takeoffEvent = events[1];
      var landingEvent = events[2];
      airMinutes = Math.round((landingEvent.at - takeoffEvent.at) / Time.MINUTE_MS);
      airRecorded = true;
    }

    return {
      ok: true,
      error: null,
      kind: mode,
      events: events,
      start: startEvent.at,
      takeoff: airRecorded ? events[1].at : null,
      landing: airRecorded ? events[2].at : null,
      shutdown: shutdownEvent.at,
      airRecorded: airRecorded,
      durations: { airMinutes: airMinutes, flightMinutes: flightMinutes },
      adjusted: adjusted
    };
  }

  /** Convert a resolved result to the minimal payload persisted by the store. */
  function toRecordPayload(result) {
    if (!result || !result.ok) throw new Error('Cannot build a payload from an invalid entry.');
    return {
      kind: result.kind || 'real',
      start: result.start,
      // Explicit nulls clear stale air fields when an edit switches a complete
      // real record to a minimal real or simulator record.
      takeoff: result.airRecorded ? result.takeoff : null,
      landing: result.airRecorded ? result.landing : null,
      shutdown: result.shutdown
    };
  }

  return {
    FIELDS: FIELDS,
    AIR_KEYS: AIR_KEYS,
    REQUIRED_KEYS: REQUIRED_KEYS,
    parseEntryInput: parseEntryInput,
    toRecordPayload: toRecordPayload
  };
});
