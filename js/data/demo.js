/*!
 * SkyLog · demo data
 * Generated relative to the current minute so the rolling windows always show
 * meaningful values, whatever time of day the preview is opened.
 *
 * ?demo=1 uses an in-memory store seeded with these records; real data is
 * never touched and demo changes disappear on refresh.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('../core/time.js'));
  } else {
    root.SkyLog = root.SkyLog || {};
    root.SkyLog.Demo = factory(root.SkyLog.Time);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Time) {
  'use strict';

  var M = Time.MINUTE_MS;

  // endOffset = minutes before "now" at which the engine was shut down.
  // flight = 关车 − 开车; air = 落地 − 起飞; taxiOut = 起飞 − 开车.
  // Real records may omit the air pair (and then never count air time);
  // simulator records always omit it and count every minute as flight time.
  var SPECS = [
    { id: 'demo-1', kind: 'real', flight: 170, air: 135, taxiOut: 15, endOffset: 20 },
    { id: 'demo-2', kind: 'sim', flight: 90, endOffset: 420 },
    { id: 'demo-3', kind: 'real', flight: 90, endOffset: 1205 },
    { id: 'demo-4', kind: 'real', flight: 95, air: 55, taxiOut: 15, endOffset: 4500 },
    { id: 'demo-5', kind: 'sim', flight: 80, endOffset: 7265 },
    { id: 'demo-6', kind: 'real', flight: 75, endOffset: 10000 },
    { id: 'demo-7', kind: 'real', flight: 100, air: 70, taxiOut: 12, endOffset: 17460 },
    { id: 'demo-8', kind: 'sim', flight: 60, endOffset: 20000 }
  ];

  function createDemoEntries(now) {
    var nowActual = now == null ? Date.now() : now;
    var nowMinute = Time.floorMinute(nowActual);
    var createdAt = nowActual;

    var records = SPECS.map(function (spec) {
      var shutdown = nowMinute - spec.endOffset * M;
      var start = shutdown - spec.flight * M;
      var record = {
        id: spec.id,
        kind: spec.kind,
        start: start,
        shutdown: shutdown,
        createdAt: createdAt,
        updatedAt: createdAt
      };

      if (spec.kind === 'real' && spec.air != null) {
        var takeoff = start + spec.taxiOut * M;
        var landing = takeoff + spec.air * M;
        record.takeoff = takeoff;
        record.landing = landing;
      }

      return record;
    });

    records.sort(function (a, b) {
      return b.start - a.start;
    });
    return records;
  }

  function createDemoFormInput(now) {
    // The demo store already contains a recent real flight ending 20 minutes
    // ago, so a same-day prefill can overlap it (and the overlap guard would
    // reject the demo). Prefill tomorrow's planned flight instead: it keeps
    // the demo form valid at any time of day and also demonstrates future plans.
    var base = now == null ? Date.now() : now;
    var tomorrow = Time.formatDateISO(Time.addDays(Time.startOfDay(base), 1));
    return {
      start: { time: '09:12', date: tomorrow },
      takeoff: { time: '09:24', date: tomorrow },
      landing: { time: '11:39', date: tomorrow },
      shutdown: { time: '11:54', date: tomorrow }
    };
  }

  return {
    createDemoEntries: createDemoEntries,
    createDemoFormInput: createDemoFormInput
  };
});
