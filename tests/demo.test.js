'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Time = require('../js/core/time.js');
const Calc = require('../js/core/calc.js');
const Entry = require('../js/core/entry.js');
const Demo = require('../js/data/demo.js');

const NOW = Time.makeLocalDate(2026, 12, 16, 15, 54, 30, 0);

test('demo records produce stable, meaningful rolling totals at the reference time', () => {
  const records = Demo.createDemoEntries(NOW);
  assert.equal(records.length, 8);
  assert.deepEqual(
    records.map((record) => record.id),
    ['demo-1', 'demo-2', 'demo-3', 'demo-4', 'demo-5', 'demo-6', 'demo-7', 'demo-8']
  );
  assert.deepEqual(records.map((record) => record.kind), [
    'real', 'sim', 'real', 'real', 'sim', 'real', 'real', 'sim'
  ]);

  const stats = Calc.computeStats(records, NOW);
  assert.equal(stats.window24.flightMinutes, 350);
  assert.equal(stats.window24.realMinutes, 260);
  assert.equal(stats.window24.simMinutes, 90);
  assert.equal(stats.window24.airMinutes, 135);
  assert.equal(stats.window24.count, 3);
  assert.equal(stats.window168.flightMinutes, 600);
  assert.equal(stats.window168.realMinutes, 430);
  assert.equal(stats.window168.simMinutes, 170);
  assert.equal(stats.window168.airMinutes, 190);
  assert.equal(stats.window168.count, 6);
  assert.equal(stats.month.flightMinutes, 760);
  assert.equal(stats.month.realMinutes, 530);
  assert.equal(stats.month.simMinutes, 230);
  assert.equal(stats.month.airMinutes, 260);
  assert.equal(stats.month.count, 8);
  assert.equal(
    stats.buckets.reduce((total, bucket) => total + bucket.flightMinutes, 0),
    stats.window168.flightMinutes
  );
  assert.deepEqual(
    stats.monthDays.filter((day) => day.flightMinutes > 0).map((day) => day.day),
    [2, 4, 9, 11, 13, 15, 16]
  );
});

test('demo records are ordered newest first and never in the future', () => {
  const records = Demo.createDemoEntries(NOW);
  for (let i = 1; i < records.length; i++) {
    assert.ok(records[i - 1].start >= records[i].start);
  }
  for (const record of records) {
    assert.ok(record.shutdown <= NOW);
    assert.ok(record.start < record.shutdown);
    assert.ok(record.kind === 'real' || record.kind === 'sim');
    if (record.kind === 'sim') {
      assert.equal(record.takeoff, undefined);
      assert.equal(record.landing, undefined);
    } else if (record.takeoff !== undefined) {
      assert.ok(record.start <= record.takeoff);
      assert.ok(record.takeoff <= record.landing);
      assert.ok(record.landing <= record.shutdown);
    }
  }
});

test('the demo preview form is valid and shows 02:15 air / 02:42 flight', () => {
  const result = Entry.parseEntryInput(Demo.createDemoFormInput(NOW), NOW);
  assert.equal(result.ok, true);
  assert.deepEqual(result.durations, { airMinutes: 135, flightMinutes: 162 });
  assert.deepEqual(result.events.map((event) => Time.formatClock(event.at)), ['09:12', '09:24', '11:39', '11:54']);
});

test('demo records never overlap each other and the prefilled demo entry is clear of them', () => {
  const records = Demo.createDemoEntries(NOW);
  records.forEach((record) => {
    assert.equal(Calc.findOverlap(records, record.start, record.shutdown, record.id), null, record.id);
  });
  const form = Entry.parseEntryInput(Demo.createDemoFormInput(NOW), NOW);
  assert.equal(form.ok, true);
  assert.equal(Calc.findOverlap(records, form.start, form.shutdown), null);
  assert.ok(form.start > NOW, 'the prefilled demo entry is a planned next-day flight');
});
