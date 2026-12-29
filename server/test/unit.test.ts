import { clientOrigin } from '../src/utils/origin';
import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarDay, dateKey, daysUntil, shift, validZone } from '../src/utils/calendar';
import { challengeTotals, streaks } from '../src/services/scoring.service';
import { createChallengeSchema } from '../src/services/challenge.service';

const today = new Date('2026-03-09');
const yesterday = shift(today, -1);
const week = daysUntil(shift(today, -6), shift(today, 1));

test('date keys respect the profile timezone across midnight and DST', () => {
  const now = new Date('2026-03-08T19:00:00Z');
  assert.equal(dateKey(calendarDay('Asia/Kolkata', now)), '2026-03-09');
  assert.equal(dateKey(calendarDay('America/New_York', now)), '2026-03-08');
  assert.equal(dateKey(calendarDay('America/New_York', new Date('2026-03-09T04:00Z'))), '2026-03-09');
  assert.equal(validZone('Made/Up'), false);
  assert.equal(week.length, 7);
  assert.deepEqual(daysUntil(today, yesterday), []);
});

test('duplicate dates, gaps, stale runs and unfinished today', () => {
  assert.equal(streaks([yesterday, today, today], today).current, 2);
  assert.equal(streaks([yesterday, shift(today, -3)], today).current, 1);
  assert.equal(streaks([shift(today, -2)], today).current, 0);
  assert.equal(streaks([shift(today, 1)], today).longest, 0);
});

test('milestones are deterministic, grace preserves streaks but not perfect weeks', () => {
  const stats = week.map(date => ({ date, score: 1, streakContributed: true, graceDayUsed: false }));
  for (let i = 0; i < 2; i++) assert.equal(challengeTotals(stats, today, false).score, 32);
  stats[3].graceDayUsed = true;
  stats[3].score = 0;
  assert.equal(challengeTotals(stats, today, false).score, 21);
  assert.equal(challengeTotals(stats, today, true).score, 46);
  stats.pop();
  assert.equal(challengeTotals(stats, today, false).score, 5);
});

test('rejects impossible dates and blank challenge names', () => {
  const form = { name: 'Read', duration: '15', startDate: '2026-02-28',
    tasks: [{ title: 'Book', taskType: 'MANDATORY' }] };
  assert.ok(createChallengeSchema.safeParse(form).success);
  assert.ok(createChallengeSchema.safeParse({ ...form, duration: '7' }).success);
  const custom = { ...form, duration: 'custom' };
  assert.ok(createChallengeSchema.safeParse({ ...custom, endDate: form.startDate }).success);
  assert.ok(!createChallengeSchema.safeParse(custom).success);
  assert.ok(!createChallengeSchema.safeParse({ ...custom, endDate: '2026-02-27' }).success);
  assert.ok(!createChallengeSchema.safeParse({ ...custom, endDate: '2026-02-30' }).success);
  assert.ok(!createChallengeSchema.safeParse({ ...form, startDate: '2026-02-30' }).success);
  assert.ok(!createChallengeSchema.safeParse({ ...form, name: ' ' }).success);
});

test('production requires an explicit HTTPS frontend origin', () => {
  const production = { NODE_ENV: 'production' };
  assert.equal(clientOrigin({}), 'http://localhost:5173');
  assert.equal(clientOrigin({ ...production, CLIENT_URL: 'https://app.example.com/' }), 'https://app.example.com');
  for (const CLIENT_URL of ['', '*', 'http://app.example.com', 'https://*.example.com', 'https://app.example.com/path']) {
    assert.throws(() => clientOrigin({ ...production, CLIENT_URL }), /CLIENT_URL/);
  }
});
