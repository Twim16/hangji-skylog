'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Time = require('../js/core/time.js');
const Calc = require('../js/core/calc.js');

// Records are minute-aligned; NOW is minute-aligned too. (The engine floors
// any real "now" with seconds to the current minute.)
const NOW = Time.makeLocalDate(2026, 12, 16, 15, 54, 0, 0);
const MIN = Time.MINUTE_MS;
const HOUR = Time.HOUR_MS;

function at(dayOffset, hour, minute) {
  return Time.makeLocalDate(2026, 12, 16 + dayOffset, hour, minute);
}

function flight(id, start, takeoff, landing, shutdown) {
  return {
    id: id,
    start: start,
    takeoff: takeoff,
    landing: landing,
    shutdown: shutdown,
    createdAt: start,
    updatedAt: start
  };
}

// Mirrors the demo data at NOW (2026-12-16 15:54):
// 24h = 105 + 170 = 275, 168h = 275 + 135 + 90 = 500, month = 500 + 125 = 625.
const RECORDS = [
  flight('B', at(0, 12, 44), at(0, 12, 59), at(0, 15, 14), at(0, 15, 34)), // two hours ago
  flight('A', at(-1, 18, 4), at(-1, 18, 19), at(-1, 19, 34), at(-1, 19, 49)), // yesterday evening
  flight('C', at(-3, 10, 39), at(-3, 10, 49), at(-3, 12, 49), at(-3, 12, 54)),
  flight('D', at(-5, 13, 19), at(-5, 13, 29), at(-5, 14, 44), at(-5, 14, 49)),
  flight('E', at(-12, 10, 49), at(-12, 11, 1), at(-12, 12, 46), at(-12, 12, 54))
];

test('durationsOf computes air and flight durations from the four timestamps', () => {
  assert.deepEqual(Calc.durationsOf(RECORDS[0]), { airMinutes: 135, flightMinutes: 170 });
  assert.deepEqual(Calc.durationsOf(RECORDS[1]), { airMinutes: 75, flightMinutes: 105 });
});

test('durationsOf handles real-minimal and simulator records without air time', () => {
  const minimal = { start: 1000, shutdown: 1000 + 90 * MIN, kind: 'real' };
  const sim = { start: 1000, shutdown: 1000 + 75 * MIN, kind: 'sim' };
  assert.deepEqual(Calc.durationsOf(minimal), { airMinutes: 0, flightMinutes: 90 });
  assert.deepEqual(Calc.durationsOf(sim), { airMinutes: 0, flightMinutes: 75 });
  assert.equal(Calc.isUsable(minimal), true);
  assert.equal(Calc.isUsable(sim), true);
  assert.equal(Calc.isUsable({ start: 1000, takeoff: 1500, shutdown: 3000 }), false);
  assert.equal(Calc.isUsable({ start: 1000, takeoff: 1500, landing: 2500, shutdown: 3000 }), true);
});

test('overlapMs clips to the intersection and never returns negative values', () => {
  assert.equal(Calc.overlapMs(0, 10, 5, 15), 5);
  assert.equal(Calc.overlapMs(0, 10, 10, 20), 0);
  assert.equal(Calc.overlapMs(20, 30, 0, 10), 0);
  assert.equal(Calc.overlapMs(0, 100, 20, 80), 60);
});

test('rolling 24h, rolling 168h and calendar-month totals', () => {
  const stats = Calc.computeStats(RECORDS, NOW);

  assert.equal(Time.formatDateISO(stats.now), '2026-12-16');
  assert.equal(Time.formatClock(stats.now), '15:54');
  assert.deepEqual(stats.window24.segments.map((s) => s.id), ['A', 'B']);

  assert.equal(stats.window24.flightMinutes, 275);
  assert.equal(stats.window24.airMinutes, 210);
  assert.equal(stats.window24.count, 2);
  assert.equal(stats.window24.start, NOW - Time.DAY_MS);

  assert.equal(stats.window168.flightMinutes, 500);
  assert.equal(stats.window168.airMinutes, 405);
  assert.equal(stats.window168.count, 4);
  assert.equal(stats.window168.start, NOW - Time.WEEK_MS);

  assert.equal(stats.month.flightMinutes, 625);
  assert.equal(stats.month.airMinutes, 510);
  assert.equal(stats.month.count, 5);
  assert.equal(stats.month.start, Time.makeLocalDate(2026, 12, 1));
});

test('the 24h window is continuous and not a calendar day', () => {
  const stats = Calc.computeStats(RECORDS, NOW);

  // A is on the previous calendar day (Dec 15) but only 20 hours old at NOW.
  assert.equal(stats.window24.segments.some((segment) => segment.id === 'A'), true);
  // A flight that ended 25 hours ago is outside the window, even though it
  // comfortably fits inside a calendar-day bucket.
  const boundary = [flight('old', NOW - 27 * HOUR, NOW - 26 * HOUR, NOW - 25.5 * HOUR, NOW - 25 * HOUR)];
  const boundaryStats = Calc.computeStats(boundary, NOW);
  assert.equal(boundaryStats.window24.count, 0);

  // A full flight at the exact left edge is included, and a flight that ends
  // exactly at the left edge has already fallen out.
  const edge = [
    flight('inside', NOW - 24 * HOUR, NOW - 24 * HOUR + 10 * MIN, NOW - 24 * HOUR + 50 * MIN, NOW - 24 * HOUR + HOUR),
    flight('gone', NOW - 26 * HOUR, NOW - 25 * HOUR, NOW - 24 * HOUR, NOW - 24 * HOUR)
  ];
  const edgeStats = Calc.computeStats(edge, NOW);
  assert.equal(edgeStats.window24.flightMinutes, 60);
  assert.equal(edgeStats.window24.count, 1);
});

test('a completed flight leaves the rolling 24h window minute by minute', () => {
  // Ends at NOW - 24h + 10m. At NOW it still contributes 10 minutes.
  const record = flight(
    'roll',
    NOW - 25 * HOUR,
    NOW - 25 * HOUR + 15 * MIN,
    NOW - 25 * HOUR + 55 * MIN,
    NOW - 24 * HOUR + 10 * MIN
  );

  assert.equal(Calc.computeStats([record], NOW).window24.flightMinutes, 10);
  assert.equal(Calc.computeStats([record], NOW + 9 * MIN).window24.flightMinutes, 1);
  assert.equal(Calc.computeStats([record], NOW + 10 * MIN).window24.flightMinutes, 0);
  assert.equal(Calc.computeStats([record], NOW + 11 * MIN).window24.flightMinutes, 0);
});

test('rolling windows update when the current minute advances, anchored on the current minute', () => {
  const record = flight('f', NOW - 3 * HOUR, NOW - 3 * HOUR + 10 * MIN, NOW - 2 * HOUR, NOW - 2 * HOUR + 10 * MIN);
  const atNow = Calc.computeStats([record], NOW + 40 * 1000); // seconds are ignored
  const atNextMinute = Calc.computeStats([record], NOW + 43 * MIN);
  assert.equal(atNow.now, NOW);
  assert.equal(atNow.window24.flightMinutes, 70);
  assert.equal(atNextMinute.window24.flightMinutes, 70);
  assert.equal(atNextMinute.window24.end, NOW + 43 * MIN);
});

test('a record that crosses the window edge is clipped, not dropped or double counted', () => {
  // 2-hour flight starting 25 hours ago: 1 hour overlaps the last 24 hours.
  const record = flight(
    'edge',
    NOW - 25 * HOUR,
    NOW - 25 * HOUR + 10 * MIN,
    NOW - 25 * HOUR + 70 * MIN,
    NOW - 23 * HOUR
  );
  const stats = Calc.computeStats([record], NOW);
  assert.equal(stats.window24.flightMinutes, 60);
  // Only the final 10 minutes of the in-air interval fall after the window start.
  assert.equal(stats.window24.airMinutes, 10);
  assert.equal(stats.window24.count, 1);
  assert.equal(stats.window168.flightMinutes, 120);
  assert.equal(stats.window168.airMinutes, 60);
  assert.deepEqual(stats.window24.segments[0], {
    id: 'edge',
    start: NOW - 24 * HOUR,
    end: NOW - 23 * HOUR,
    minutes: 60,
    kind: 'real'
  });
});

test('future parts of a record are only counted once they happen', () => {
  // Just landed, engine still running for 60 more minutes.
  const record = flight(
    'running',
    NOW - 30 * MIN,
    NOW - 20 * MIN,
    NOW - 10 * MIN,
    NOW + 60 * MIN
  );
  const nowStats = Calc.computeStats([record], NOW);
  assert.equal(nowStats.window24.flightMinutes, 30);
  const laterStats = Calc.computeStats([record], NOW + 60 * MIN);
  assert.equal(laterStats.window24.flightMinutes, 90);
  const anHourLater = Calc.computeStats([record], NOW + 120 * MIN);
  assert.equal(anHourLater.window24.flightMinutes, 90);
});

test('the month window is a calendar month, clips last month and never includes the future', () => {
  const jan1 = Time.makeLocalDate(2027, 1, 1, 1, 0, 0, 0);
  // Dec 31 23:00 -> Jan 1 02:00 (still in progress at 01:00).
  const newYear = flight(
    'newyear',
    Time.makeLocalDate(2026, 12, 31, 23, 0),
    Time.makeLocalDate(2026, 12, 31, 23, 10),
    Time.makeLocalDate(2027, 1, 1, 1, 40),
    Time.makeLocalDate(2027, 1, 1, 2, 0)
  );
  const stats = Calc.computeStats([newYear], jan1);
  // Only 00:00-01:00 of the flight falls in January and before "now".
  assert.equal(stats.month.flightMinutes, 60);
  // The rolling windows reach back into December and see the full elapsed 2h.
  assert.equal(stats.window24.flightMinutes, 120);
  assert.equal(stats.window168.flightMinutes, 120);
  assert.equal(stats.month.start, Time.makeLocalDate(2027, 1, 1));

  // A December-only flight contributes nothing to January.
  const december = flight(
    'dec',
    Time.makeLocalDate(2026, 12, 20, 10, 0),
    Time.makeLocalDate(2026, 12, 20, 10, 10),
    Time.makeLocalDate(2026, 12, 20, 11, 30),
    Time.makeLocalDate(2026, 12, 20, 11, 45)
  );
  assert.equal(Calc.computeStats([december], jan1).month.flightMinutes, 0);
});

test('the seven 24-hour buckets sum to the 168h total and the last bucket equals the 24h total', () => {
  const stats = Calc.computeStats(RECORDS, NOW);
  assert.equal(stats.buckets.length, 7);
  const sum = stats.buckets.reduce((total, bucket) => total + bucket.flightMinutes, 0);
  assert.equal(sum, stats.window168.flightMinutes);
  assert.equal(stats.buckets[6].flightMinutes, stats.window24.flightMinutes);
  assert.deepEqual(stats.buckets.map((bucket) => bucket.flightMinutes), [0, 90, 0, 135, 0, 0, 275]);
  for (let i = 0; i < 7; i++) {
    assert.equal(stats.buckets[i].end - stats.buckets[i].start, Time.DAY_MS);
  }
  assert.equal(stats.buckets[0].start, stats.window168.start);
  assert.equal(stats.buckets[6].end, stats.now);
  // Every bucket exposes its clipped flight segments for the detail rows.
  assert.deepEqual(
    stats.buckets.map((bucket) => bucket.segments.map((segment) => segment.id)),
    [[], ['D'], [], ['C'], [], [], ['A', 'B']]
  );
  stats.buckets.forEach((bucket) => {
    assert.equal(
      bucket.segments.reduce((total, segment) => total + segment.minutes, 0),
      bucket.flightMinutes
    );
    bucket.segments.forEach((segment) => {
      assert.ok(segment.start >= bucket.start);
      assert.ok(segment.end <= bucket.end);
      assert.ok(segment.end > segment.start);
    });
  });
});

test('a flight crossing a 24-hour bucket boundary appears clipped in both rows', () => {
  // 150h ago -> 140h ago (10h). Bucket 0 ends at now-144h, bucket 1 begins there.
  const record = flight(
    'cross-bucket',
    NOW - 150 * HOUR,
    NOW - 149 * HOUR,
    NOW - 141 * HOUR,
    NOW - 140 * HOUR
  );
  const stats = Calc.computeStats([record], NOW);
  assert.equal(stats.buckets[0].flightMinutes, 360);
  assert.equal(stats.buckets[1].flightMinutes, 240);
  assert.deepEqual(stats.buckets[0].segments, [
    { id: 'cross-bucket', start: NOW - 150 * HOUR, end: NOW - 144 * HOUR, minutes: 360, kind: 'real' }
  ]);
  assert.deepEqual(stats.buckets[1].segments, [
    { id: 'cross-bucket', start: NOW - 144 * HOUR, end: NOW - 140 * HOUR, minutes: 240, kind: 'real' }
  ]);
  assert.equal(stats.buckets[0].count, 1);
  assert.equal(stats.buckets[1].count, 1);
  assert.equal(stats.window168.flightMinutes, 600);
  assert.equal(stats.window168.segments[0].minutes, 600);
});

test('the calendar-week view buckets seven natural days ending with today', () => {
  const stats = Calc.computeStats(RECORDS, NOW);
  const week = stats.calendarWeek;

  assert.equal(week.buckets.length, 7);
  assert.equal(week.start, at(-6, 0, 0));
  assert.equal(week.end, NOW);
  assert.equal(week.todayStart, at(0, 0, 0));
  // Dec 10..16: D on the 11th, C on the 13th, A on the 15th, B today.
  assert.deepEqual(week.buckets.map((bucket) => bucket.flightMinutes), [0, 90, 0, 135, 0, 105, 170]);
  assert.equal(
    week.buckets.reduce((total, bucket) => total + bucket.flightMinutes, 0),
    week.window.flightMinutes
  );
  assert.equal(week.window.flightMinutes, 500);
  assert.equal(week.window.airMinutes, 405);
  assert.equal(week.buckets[6].start, at(0, 0, 0));
  assert.equal(week.buckets[6].end, at(1, 0, 0));
  assert.equal(week.buckets[6].isToday, true);
  assert.equal(week.buckets[5].isToday, false);
  // A record from before the seven-day window is excluded; E is on Dec 4.
  assert.equal(week.buckets.some((bucket) => bucket.segments.some((segment) => segment.id === 'E')), false);
});

test('the calendar-week view clips today at now and excludes future plans', () => {
  const future = flight(
    'future',
    at(0, 16, 30),
    at(0, 16, 40),
    at(0, 17, 0),
    at(0, 17, 30)
  );
  // Started at 15:40 and still running at NOW (15:54): only 14 minutes happened.
  const running = flight(
    'running',
    at(0, 15, 40),
    at(0, 15, 45),
    at(0, 16, 0),
    at(0, 16, 20)
  );
  // Crosses midnight between Dec 15 and Dec 16: 30 minutes fall in each day.
  const crossing = flight(
    'crossing',
    at(-1, 23, 30),
    at(-1, 23, 40),
    at(0, 0, 10),
    at(0, 0, 30)
  );
  const stats = Calc.computeStats([future, running, crossing], NOW);
  const week = stats.calendarWeek;

  assert.deepEqual(
    week.buckets.map((bucket) => bucket.flightMinutes),
    [0, 0, 0, 0, 0, 30, 44]
  );
  assert.equal(week.buckets[5].segments[0].id, 'crossing');
  assert.equal(week.buckets[5].segments[0].minutes, 30);
  assert.equal(week.buckets[6].effectiveEnd, NOW);
  assert.deepEqual(week.buckets[6].segments.map((segment) => segment.id), ['crossing', 'running']);
  assert.equal(week.buckets[6].flightMinutes, 44);
  assert.equal(week.window.flightMinutes, 74);
  assert.equal(week.window.airMinutes, 39);
  // The future-only record never appears in this live view.
  assert.equal(
    week.buckets.some((bucket) => bucket.segments.some((segment) => segment.id === 'future')),
    false
  );
  assert.equal(week.window.segments.some((segment) => segment.id === 'future'), false);
  // Every bucket segment stays inside the natural day and the elapsed part.
  week.buckets.forEach((bucket) => {
    bucket.segments.forEach((segment) => {
      assert.ok(segment.start >= bucket.start);
      assert.ok(segment.end <= Math.min(bucket.end, NOW));
    });
  });
});

test('month days sum to the month total and identify flight days, today and the future', () => {
  const stats = Calc.computeStats(RECORDS, NOW);
  assert.equal(stats.monthDays.length, 31);
  const sum = stats.monthDays.reduce((total, day) => total + day.flightMinutes, 0);
  assert.equal(sum, stats.month.flightMinutes);

  const flightDays = stats.monthDays.filter((day) => day.flightMinutes > 0).map((day) => day.day);
  assert.deepEqual(flightDays, [4, 11, 13, 15, 16]);
  assert.equal(stats.monthDays[15].isToday, true);
  assert.equal(stats.monthDays[16].isFuture, true);
  assert.equal(stats.monthDays[16].flightMinutes, 0);
  assert.equal(stats.monthDays.filter((day) => day.isToday).length, 1);
});

test('invalid records are ignored instead of corrupting the totals', () => {
  const stats = Calc.computeStats(
    [
      ...RECORDS,
      null,
      {},
      { id: 'bad', start: 10, takeoff: 5, landing: 20, shutdown: 30 },
      { id: 'zero', start: 10, takeoff: 10, landing: 10, shutdown: 10 }
    ],
    NOW
  );
  assert.equal(stats.window24.flightMinutes, 275);
  assert.equal(stats.window168.flightMinutes, 500);
  assert.equal(stats.month.flightMinutes, 625);
  assert.equal(stats.monthDays.reduce((total, day) => total + day.flightMinutes, 0), 625);
});

test('the month strip handles a 28-day February', () => {
  const feb = Time.makeLocalDate(2026, 2, 10, 12, 0);
  const stats = Calc.computeStats([], feb);
  assert.equal(stats.monthDays.length, 28);
  assert.equal(stats.monthDays[9].isToday, true);
  assert.deepEqual(stats.window24.segments, []);
  assert.deepEqual(stats.buckets.map((bucket) => bucket.flightMinutes), [0, 0, 0, 0, 0, 0, 0]);
});

test('window stats split flight time into real and simulator minutes, and only complete real records add air', () => {
  const mixed = [
    flight('real-full', NOW - 60 * MIN, NOW - 50 * MIN, NOW - 20 * MIN, NOW), // 60 flight / 30 air
    { id: 'real-min', kind: 'real', start: NOW - 90 * MIN, shutdown: NOW - 30 * MIN },
    { id: 'sim', kind: 'sim', start: NOW - 30 * MIN, shutdown: NOW }
  ];
  const stats = Calc.windowStats(mixed, NOW - 2 * HOUR, NOW);

  assert.equal(stats.flightMinutes, 60 + 60 + 30);
  assert.equal(stats.realMinutes, 120);
  assert.equal(stats.simMinutes, 30);
  assert.equal(stats.airMinutes, 30);
  assert.equal(stats.count, 3);
  assert.deepEqual(
    stats.segments.map((segment) => [segment.id, segment.kind]),
    [
      ['real-min', 'real'],
      ['real-full', 'real'],
      ['sim', 'sim']
    ]
  );
});

test('the rolling totals stay split-aware while the arbitrary (explicit) window can include future plans', () => {
  const planned = {
    id: 'planned',
    kind: 'real',
    start: NOW + 60 * MIN,
    takeoff: NOW + 70 * MIN,
    landing: NOW + 100 * MIN,
    shutdown: NOW + 120 * MIN
  };
  const monthDay = Calc.computeStats([planned], NOW);
  assert.equal(monthDay.window24.flightMinutes, 0);
  assert.equal(monthDay.window24.realMinutes, 0);
  assert.equal(monthDay.window168.flightMinutes, 0);
  assert.equal(monthDay.month.flightMinutes, 0);

  const explicit = Calc.windowStats([planned], NOW, NOW + 3 * HOUR);
  assert.equal(explicit.flightMinutes, 60);
  assert.equal(explicit.realMinutes, 60);
  assert.equal(explicit.simMinutes, 0);
  assert.equal(explicit.airMinutes, 30);
  assert.equal(explicit.count, 1);
});

test('real-sim splits on rolling windows, buckets and month days always add up', () => {
  const mixed = [
    ...RECORDS,
    { id: 'sim-recent', kind: 'sim', start: NOW - 50 * MIN, shutdown: NOW - 20 * MIN },
    { id: 'real-minimal-recent', kind: 'real', start: NOW - 40 * MIN, shutdown: NOW - 10 * MIN }
  ];
  const stats = Calc.computeStats(mixed, NOW);
  for (const key of ['window24', 'window168', 'month']) {
    assert.equal(stats[key].realMinutes + stats[key].simMinutes, stats[key].flightMinutes, key);
  }
  stats.buckets.forEach((bucket) => {
    assert.equal(bucket.realMinutes + bucket.simMinutes, bucket.flightMinutes);
    assert.equal(
      bucket.segments.reduce((total, segment) => total + segment.minutes, 0),
      bucket.flightMinutes
    );
  });
  stats.monthDays.forEach((day) => {
    assert.equal(day.realMinutes + day.simMinutes, day.flightMinutes);
  });
});

test('findOverlap detects real/sim conflicts, allows touching edges and ignores the edited record', () => {
  const real = {
    id: 'real-flight',
    kind: 'real',
    start: NOW - 180 * MIN,
    takeoff: NOW - 170 * MIN,
    landing: NOW - 60 * MIN,
    shutdown: NOW - 30 * MIN
  };
  const sim = {
    id: 'sim-flight',
    kind: 'sim',
    start: NOW - 20 * MIN,
    shutdown: NOW + 40 * MIN
  };
  const records = [real, sim];

  // A simulator slot in the middle of the real flight conflicts.
  assert.equal(Calc.findOverlap(records, NOW - 120 * MIN, NOW - 90 * MIN).id, 'real-flight');
  // A real slot in the middle of the sim flight conflicts too.
  assert.equal(Calc.findOverlap(records, NOW - 10 * MIN, NOW + 10 * MIN).id, 'sim-flight');
  // The start/end edges may touch without overlapping.
  assert.equal(Calc.findOverlap(records, NOW - 30 * MIN, NOW - 20 * MIN), null);
  assert.equal(Calc.findOverlap(records, NOW - 200 * MIN, NOW - 180 * MIN), null);
  // Editing a record ignores itself but still sees other conflicts.
  assert.equal(Calc.findOverlap(records, NOW - 180 * MIN, NOW - 30 * MIN, 'real-flight'), null);
  assert.equal(
    Calc.findOverlap(records, NOW - 180 * MIN, NOW + 20 * MIN, 'real-flight').id,
    'sim-flight'
  );
  // Invalid candidates / records are ignored.
  assert.equal(Calc.findOverlap(records, NOW, NOW), null);
  assert.equal(Calc.findOverlap([...records, { id: 'bad', start: 1000, shutdown: 1000 }], NOW - 120 * MIN, NOW - 90 * MIN).id, 'real-flight');
});

test('findOverlap picks the earliest overlapping record when several match', () => {
  const a = { id: 'a', kind: 'real', start: NOW - 60 * MIN, shutdown: NOW - 20 * MIN };
  const b = { id: 'b', kind: 'sim', start: NOW - 40 * MIN, shutdown: NOW + 20 * MIN };
  assert.equal(Calc.findOverlap([b, a], NOW - 50 * MIN, NOW).id, 'a');
});
