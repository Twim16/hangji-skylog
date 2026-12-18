'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Time = require('../js/core/time.js');

const NOW = Time.makeLocalDate(2026, 12, 16, 15, 54, 30, 0);

test('parseTime accepts common 24-hour inputs', () => {
  assert.deepEqual(Time.parseTime('09:30'), { hour: 9, minute: 30, minutes: 570 });
  assert.deepEqual(Time.parseTime('9:30'), { hour: 9, minute: 30, minutes: 570 });
  assert.deepEqual(Time.parseTime('0930'), { hour: 9, minute: 30, minutes: 570 });
  assert.deepEqual(Time.parseTime('930'), { hour: 9, minute: 30, minutes: 570 });
  assert.deepEqual(Time.parseTime('9'), { hour: 9, minute: 0, minutes: 540 });
  assert.deepEqual(Time.parseTime('23:59'), { hour: 23, minute: 59, minutes: 1439 });
  assert.deepEqual(Time.parseTime('０９：３０'), { hour: 9, minute: 30, minutes: 570 });
  assert.equal(Time.parseTime(''), null);
  assert.equal(Time.parseTime('   '), null);
  assert.equal(Time.parseTime('24:00'), null);
  assert.equal(Time.parseTime('12:60'), null);
  assert.equal(Time.parseTime('abc'), null);
  assert.equal(Time.parseTime('12345'), null);
});

test('normalizeTime produces HH:MM', () => {
  assert.equal(Time.normalizeTime('930'), '09:30');
  assert.equal(Time.normalizeTime('1430'), '14:30');
  assert.equal(Time.normalizeTime('7'), '07:00');
  assert.equal(Time.normalizeTime('bad'), null);
});

test('parseDate supports full, short and compact dates', () => {
  assert.deepEqual(Time.parseDate('2026-12-16', NOW), { year: 2026, month: 12, day: 16 });
  assert.deepEqual(Time.parseDate('2026/12/6', NOW), { year: 2026, month: 12, day: 6 });
  assert.deepEqual(Time.parseDate('2026年12月16日', NOW), { year: 2026, month: 12, day: 16 });
  assert.deepEqual(Time.parseDate('20261216', NOW), { year: 2026, month: 12, day: 16 });
  assert.deepEqual(Time.parseDate('12-16', NOW), { year: 2026, month: 12, day: 16 });
  assert.deepEqual(Time.parseDate('1216', NOW), { year: 2026, month: 12, day: 16 });
  assert.equal(Time.parseDate('', NOW), null);
  assert.equal(Time.parseDate('2026-02-30', NOW), null);
  assert.equal(Time.parseDate('2026-13-01', NOW), null);
  assert.equal(Time.parseDate('16-12', NOW), null);
  assert.equal(Time.parseDate('tomorrow', NOW), null);
  // Uses the reference year for year-less dates.
  assert.deepEqual(Time.parseDate('01-02', Time.makeLocalDate(2027, 1, 5, 0, 0)), { year: 2027, month: 1, day: 2 });
});

test('leap years are validated', () => {
  assert.equal(Time.validateDateParts(2024, 2, 29), true);
  assert.equal(Time.validateDateParts(2026, 2, 29), false);
  assert.equal(Time.validateDateParts(2026, 4, 31), false);
  assert.equal(Time.validateDateParts(2026, 12, 31), true);
});

test('buildDateTime and formatting round-trip in local time', () => {
  const ts = Time.buildDateTime({ year: 2026, month: 12, day: 16 }, { hour: 9, minute: 5 });
  assert.equal(Time.formatClock(ts), '09:05');
  assert.equal(Time.formatClock(ts, true), '09:05:00');
  assert.equal(Time.formatDateISO(ts), '2026-12-16');
  assert.equal(Time.formatDateSlash(ts), '2026.12.16');
  assert.equal(Time.formatHeaderDate(ts), '2026.12.16 · 周三');
  assert.equal(Time.formatDateBlock(ts, NOW).day, '16');
  assert.equal(Time.formatDateBlock(ts, NOW).meta, '12月 · 周三');
  assert.equal(Time.formatDateBlock(ts, Time.makeLocalDate(2027, 1, 1)).meta, '2026年12月 · 周三');
});

test('formatStamp includes the year only when it differs from the reference', () => {
  const ts = Time.makeLocalDate(2026, 12, 15, 15, 54);
  assert.equal(Time.formatStamp(ts, NOW), '12.15 15:54');
  assert.equal(Time.formatStamp(ts, Time.makeLocalDate(2027, 1, 1)), '2026.12.15 15:54');
});

test('formatMonthDayDot gives compact immutable date labels', () => {
  assert.equal(Time.formatMonthDayDot(Time.makeLocalDate(2026, 12, 9, 23, 59)), '12.09');
  assert.equal(Time.formatMonthDayDot(Time.makeLocalDate(2027, 1, 1, 0, 0)), '01.01');
});

test('formatHM and duration labels', () => {
  assert.deepEqual(Time.formatHM(0), { text: '00:00', hours: 0, minutes: 0, totalMinutes: 0 });
  assert.deepEqual(Time.formatHM(65), { text: '01:05', hours: 1, minutes: 5, totalMinutes: 65 });
  assert.equal(Time.formatHM(275).text, '04:35');
  assert.equal(Time.formatHM(600).text, '10:00');
  assert.equal(Time.formatHM(6000).text, '100:00');
  assert.equal(Time.formatDurationLabel(0), '0 分钟');
  assert.equal(Time.formatDurationLabel(45), '45 分钟');
  assert.equal(Time.formatDurationLabel(120), '2 小时');
  assert.equal(Time.formatDurationLabel(275), '4 小时 35 分钟');
});

test('calendar helpers are local and DST-safe', () => {
  const base = Time.makeLocalDate(2026, 12, 31, 23, 30);
  const next = Time.addDays(base, 1);
  // Adding one local day keeps the local wall-clock hour (unless a DST shift occurs).
  assert.equal(Time.formatDateISO(next), '2027-01-01');
  assert.equal(Time.formatClock(next), '23:30');
  assert.equal(Time.daysInMonth(Time.makeLocalDate(2026, 2, 1)), 28);
  assert.equal(Time.daysInMonth(Time.makeLocalDate(2024, 2, 1)), 29);
  assert.equal(Time.startOfMonth(Time.makeLocalDate(2026, 12, 16, 15, 54)), Time.makeLocalDate(2026, 12, 1));
});

test('floorMinute truncates seconds and milliseconds', () => {
  const ts = NOW + 25 * 1000;
  assert.equal(Time.floorMinute(ts), Time.makeLocalDate(2026, 12, 16, 15, 54));
});
