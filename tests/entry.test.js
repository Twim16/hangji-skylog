'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Time = require('../js/core/time.js');
const Entry = require('../js/core/entry.js');

const NOW = Time.makeLocalDate(2026, 12, 16, 15, 54, 30, 0);

function input(start, takeoff, landing, shutdown) {
  const make = (value) => {
    if (Array.isArray(value)) return { time: value[0], date: value[1] || '' };
    return { time: value, date: '' };
  };
  return {
    start: make(start),
    takeoff: make(takeoff),
    landing: make(landing),
    shutdown: make(shutdown)
  };
}

function day(offset) {
  return Time.formatDateISO(Time.addDays(NOW, offset));
}

test('blank dates default to today and durations follow the two formulas', () => {
  const result = Entry.parseEntryInput(input('09:12', '09:24', '11:39', '11:54'), NOW);
  assert.equal(result.ok, true);
  assert.deepEqual(result.durations, { airMinutes: 135, flightMinutes: 162 });
  assert.deepEqual(
    result.events.map((event) => [event.key, event.at, event.autoAdjusted, event.dateExplicit]),
    [
      ['start', Time.makeLocalDate(2026, 12, 16, 9, 12), false, false],
      ['takeoff', Time.makeLocalDate(2026, 12, 16, 9, 24), false, false],
      ['landing', Time.makeLocalDate(2026, 12, 16, 11, 39), false, false],
      ['shutdown', Time.makeLocalDate(2026, 12, 16, 11, 54), false, false]
    ]
  );
  assert.deepEqual(result.adjusted, []);
});

test('blank-date cross-midnight times are rejected by default and only roll with explicit consent', () => {
  // 22:40 -> 23:00 -> 00:30 -> 00:50
  const strict = Entry.parseEntryInput(input('22:40', '23:00', '00:30', '00:50'), NOW);
  assert.equal(strict.ok, false);
  assert.equal(strict.error.field, 'landing');
  assert.match(strict.error.message, /落地时间不能早于起飞时间/);
  assert.match(strict.error.message, /如为跨午夜，请填写次日日期/);

  const result = Entry.parseEntryInput(input('22:40', '23:00', '00:30', '00:50'), NOW, {
    allowRollover: true
  });
  assert.equal(result.ok, true);
  assert.deepEqual(result.durations, { airMinutes: 90, flightMinutes: 130 });
  assert.equal(Time.formatDateISO(result.events[2].at), '2026-12-17');
  assert.equal(Time.formatDateISO(result.events[3].at), '2026-12-17');
  assert.equal(result.events[2].autoAdjusted, true);
  assert.equal(result.events[3].autoAdjusted, true);
  assert.deepEqual(result.adjusted.map((item) => [item.key, item.nextDay, item.dateText]), [
    ['landing', true, '2026-12-17'],
    ['shutdown', true, '2026-12-17']
  ]);
});

test('the rollover option keeps a whole after-midnight flight inside one overnight sequence', () => {
  const result = Entry.parseEntryInput(input('23:40', '23:52', '00:30', '00:44'), NOW, {
    allowRollover: true
  });
  assert.equal(result.ok, true);
  assert.equal(result.durations.airMinutes, 38);
  assert.equal(result.durations.flightMinutes, 64);
  assert.equal(Time.formatDateISO(result.events[0].at), '2026-12-16');
  assert.equal(Time.formatDateISO(result.events[2].at), '2026-12-17');
  assert.equal(Time.formatDateISO(result.events[3].at), '2026-12-17');
});

test('explicit dates are respected, including cross-midnight dates', () => {
  const result = Entry.parseEntryInput(
    input(['23:00', day(0)], ['23:10', day(0)], ['00:20', day(1)], ['00:40', day(1)]),
    NOW
  );
  assert.equal(result.ok, true);
  assert.deepEqual(result.durations, { airMinutes: 70, flightMinutes: 100 });
  assert.deepEqual(result.adjusted, []);
  assert.equal(Time.formatDateISO(result.events[2].at), day(1));
});

test('explicit dates that go backwards produce an ordering error, never a silent roll', () => {
  const result = Entry.parseEntryInput(
    input(['14:00', day(0)], ['13:50', day(0)], '14:30', '14:40'),
    NOW
  );
  assert.equal(result.ok, false);
  assert.equal(result.error.field, 'takeoff');
  assert.equal(result.error.part, 'time');
  assert.match(result.error.message, /起飞时间不能早于开车时间/);
});

test('rollover chains correctly after an explicit future date only when allowed', () => {
  // Start explicitly tomorrow at 10:00; a blank-dated takeoff at 10:10 follows it.
  const strict = Entry.parseEntryInput(
    input(['10:00', day(1)], '10:10', '11:00', '11:30'),
    NOW
  );
  assert.equal(strict.ok, false);
  assert.equal(strict.error.field, 'takeoff');

  const result = Entry.parseEntryInput(
    input(['10:00', day(1)], '10:10', '11:00', '11:30'),
    NOW,
    { allowRollover: true }
  );
  assert.equal(result.ok, true);
  assert.equal(Time.formatDateISO(result.events[1].at), day(1));
  assert.equal(Time.formatDateISO(result.events[3].at), day(1));
  assert.equal(result.events[1].autoAdjusted, true);
});

test('chronological order is enforced for shutdown before start / landing', () => {
  let result = Entry.parseEntryInput(input('17:00', '', '', '16:00'), NOW);
  assert.equal(result.ok, false);
  assert.equal(result.error.field, 'shutdown');
  assert.match(result.error.message, /关车时间不能早于开车时间/);
  assert.match(result.error.message, /如为跨午夜，请填写次日日期/);

  result = Entry.parseEntryInput(input('17:00', '17:10', '18:00', '17:30'), NOW);
  assert.equal(result.ok, false);
  assert.equal(result.error.field, 'shutdown');
  assert.match(result.error.message, /关车时间不能早于落地时间/);

  // Explicit dates still report an ordering error even when rollover is allowed.
  result = Entry.parseEntryInput(
    input(['17:00', day(0)], ['17:10', day(0)], ['18:00', day(0)], ['17:30', day(0)]),
    NOW,
    { allowRollover: true }
  );
  assert.equal(result.ok, false);
  assert.equal(result.error.field, 'shutdown');
  assert.match(result.error.message, /关车时间不能早于落地时间/);

});

test('missing, invalid and impossible inputs are rejected with field information', () => {
  let result = Entry.parseEntryInput(input('', '09:24', '11:39', '11:54'), NOW);
  assert.equal(result.ok, false);
  assert.equal(result.error.field, 'start');
  assert.match(result.error.message, /请填写开车时间/);

  result = Entry.parseEntryInput(input('25:00', '09:24', '11:39', '11:54'), NOW);
  assert.equal(result.ok, false);
  assert.equal(result.error.field, 'start');
  assert.equal(result.error.part, 'time');

  result = Entry.parseEntryInput(input('09:12', ['09:24', '2026-02-30'], '11:39', '11:54'), NOW);
  assert.equal(result.ok, false);
  assert.equal(result.error.field, 'takeoff');
  assert.equal(result.error.part, 'date');

  result = Entry.parseEntryInput(input('10:00', '10:00', '10:00', '10:00'), NOW);
  assert.equal(result.ok, false);
  assert.match(result.error.message, /飞行时间需大于 0/);
});

test('equal adjacent times are allowed as long as the flight has a positive duration', () => {
  const result = Entry.parseEntryInput(input('10:00', '10:00', '10:30', '10:30'), NOW);
  assert.equal(result.ok, true);
  assert.deepEqual(result.durations, { airMinutes: 30, flightMinutes: 30 });
});

test('compact and full-width time input works end to end', () => {
  const result = Entry.parseEntryInput(input('912', '924', '1139', '1154'), NOW);
  assert.equal(result.ok, true);
  assert.deepEqual(result.durations, { airMinutes: 135, flightMinutes: 162 });
  const fullWidth = Entry.parseEntryInput(input('０９：１２', '0924', '11:39', '1154'), NOW);
  assert.equal(fullWidth.ok, true);
  assert.deepEqual(fullWidth.durations, { airMinutes: 135, flightMinutes: 162 });
});

test('toRecordPayload includes kind and only the filled air timestamps', () => {
  const result = Entry.parseEntryInput(input('09:12', '09:24', '11:39', '11:54'), NOW);
  const payload = Entry.toRecordPayload(result);
  assert.deepEqual(Object.keys(payload), ['kind', 'start', 'takeoff', 'landing', 'shutdown']);
  assert.equal(payload.kind, 'real');
  assert.equal(payload.start, Time.makeLocalDate(2026, 12, 16, 9, 12));
  assert.throws(() => Entry.toRecordPayload({ ok: false }));
});

test('real records can be saved with only engine-on and engine-off', () => {
  const result = Entry.parseEntryInput(input('13:47', '', '', '16:37'), NOW, { mode: 'real' });
  assert.equal(result.ok, true);
  assert.equal(result.kind, 'real');
  assert.equal(result.airRecorded, false);
  assert.deepEqual(result.durations, { airMinutes: 0, flightMinutes: 170 });
  assert.deepEqual(result.events.map((event) => event.key), ['start', 'shutdown']);
  assert.equal(result.takeoff, null);
  assert.equal(result.landing, null);
  const payload = Entry.toRecordPayload(result);
  assert.deepEqual(payload, {
    kind: 'real',
    start: Time.makeLocalDate(2026, 12, 16, 13, 47),
    takeoff: null,
    landing: null,
    shutdown: Time.makeLocalDate(2026, 12, 16, 16, 37)
  });
});

test('a minimal real flight can roll over midnight only with the rollover option', () => {
  const strict = Entry.parseEntryInput(input('22:40', '', '', '00:50'), NOW);
  assert.equal(strict.ok, false);
  assert.equal(strict.error.field, 'shutdown');
  assert.match(strict.error.message, /关车时间不能早于开车时间/);

  const result = Entry.parseEntryInput(input('22:40', '', '', '00:50'), NOW, {
    allowRollover: true
  });
  assert.equal(result.ok, true);
  assert.deepEqual(result.durations, { airMinutes: 0, flightMinutes: 130 });
  assert.equal(Time.formatDateISO(result.shutdown), '2026-12-17');
  assert.deepEqual(result.adjusted.map((item) => [item.key, item.nextDay]), [['shutdown', true]]);
});

test('takeoff and landing must be filled as a pair', () => {
  let result = Entry.parseEntryInput(input('13:47', '14:02', '', '16:37'), NOW);
  assert.equal(result.ok, false);
  assert.equal(result.error.field, 'landing');
  assert.match(result.error.message, /起飞与落地需成对填写/);
  assert.match(result.error.message, /落地/);

  result = Entry.parseEntryInput(input('13:47', '', '16:17', '16:37'), NOW);
  assert.equal(result.ok, false);
  assert.equal(result.error.field, 'takeoff');
  assert.match(result.error.message, /成对填写/);

  result = Entry.parseEntryInput(input('13:47', '14:02', '16:17', '16:37'), NOW);
  assert.equal(result.ok, true);
  assert.equal(result.airRecorded, true);
  assert.deepEqual(result.durations, { airMinutes: 135, flightMinutes: 170 });
});

test('real records always require engine-on and engine-off', () => {
  let result = Entry.parseEntryInput(input('09:12', '', '', ''), NOW);
  assert.equal(result.ok, false);
  assert.equal(result.error.field, 'shutdown');
  assert.match(result.error.message, /请填写关车时间/);

  result = Entry.parseEntryInput(input('', '', '', '11:54'), NOW);
  assert.equal(result.ok, false);
  assert.equal(result.error.field, 'start');
});

test('simulator records use only engine-on / engine-off, ignore air inputs and count all time as flight', () => {
  const result = Entry.parseEntryInput(
    input('09:10', ['not-a-time', 'not-a-date'], '11:11', '10:40'),
    NOW,
    { mode: 'sim' }
  );
  assert.equal(result.ok, true);
  assert.equal(result.kind, 'sim');
  assert.equal(result.airRecorded, false);
  assert.deepEqual(result.durations, { airMinutes: 0, flightMinutes: 90 });
  assert.deepEqual(result.events.map((event) => event.key), ['start', 'shutdown']);
  assert.deepEqual(Entry.toRecordPayload(result), {
    kind: 'sim',
    start: Time.makeLocalDate(2026, 12, 16, 9, 10),
    takeoff: null,
    landing: null,
    shutdown: Time.makeLocalDate(2026, 12, 16, 10, 40)
  });
});

test('simulator records still validate required fields and midnight rollover consent', () => {
  let strict = Entry.parseEntryInput(input('22:40', '', '', '00:50'), NOW, { mode: 'sim' });
  assert.equal(strict.ok, false);
  assert.equal(strict.error.field, 'shutdown');

  let result = Entry.parseEntryInput(input('22:40', '', '', '00:50'), NOW, {
    mode: 'sim',
    allowRollover: true
  });
  assert.equal(result.ok, true);
  assert.deepEqual(result.durations, { airMinutes: 0, flightMinutes: 130 });
  assert.equal(Time.formatDateISO(result.shutdown), '2026-12-17');

  result = Entry.parseEntryInput(input('22:40', '', '', ''), NOW, { mode: 'sim' });
  assert.equal(result.ok, false);
  assert.equal(result.error.field, 'shutdown');
});

test('a date without a time on an optional air field is a clear error', () => {
  const result = Entry.parseEntryInput(
    input('09:12', ['', day(0)], '', '11:54'),
    NOW
  );
  assert.equal(result.ok, false);
  assert.equal(result.error.field, 'takeoff');
  assert.equal(result.error.part, 'time');
});
