import './database-env';
import { seedDemo } from '../prisma/seed';
import test from 'node:test';
import { z } from 'zod';
import express from 'express';
import { once } from 'node:events';
import dailyRoutes from '../src/routes/daily.routes';
import userRoutes from '../src/routes/user.routes';
import { errorHandler } from '../src/middleware/errorHandler';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import prisma from '../src/utils/prisma';
import { calendarDay, dateKey, shift } from '../src/utils/calendar';
import { createChallenge, deleteChallenge, updateChallenge } from '../src/services/challenge.service';
import { getTodayTasks, setTaskCompleted } from '../src/services/daily.service';
import { getHeatmapData, getOverviewStats } from '../src/services/stats.service';
import { createTask, deleteTask, updateTask } from '../src/services/task.service';
import { getDashboard } from '../src/services/dashboard.service';
import { getHistory } from '../src/services/daily.service';
import { applyGraceDay, checkMissedDays } from '../src/services/streak.service';
import { ensureSchedule, withUser } from '../src/services/progress.service';
import { getOrGenerateReport } from '../src/services/report.service';

const task = { title: 'Read', taskType: 'MANDATORY', difficulty: 'EASY', category: 'LEARNING' } as const;
const today = calendarDay('Asia/Kolkata');
const yesterday = shift(today, -1);
const form = { name: 'Study', startDate: dateKey(yesterday), duration: '15', tasks: [task] } as const;

test('PostgreSQL challenge lifecycle', async t => {
  const key = randomUUID();
  const { id } = await prisma.user.create({
    data: { clerkId: key, email: key + '@example.invalid', timezone: 'Asia/Kolkata' },
  });
  t.after(async () => {
    await prisma.challenge.deleteMany({ where: { userId: id } });
    await prisma.user.delete({ where: { id } });
    await prisma.$disconnect();
  });

  await t.test('a week and an inclusive custom range have the same scheduling boundary', async () => {
    const startDate = dateKey(shift(today, 1));
    for (const range of [{ duration: '7' }, { duration: 'custom', endDate: dateKey(shift(today, 7)) }] as const) {
      const created = await createChallenge(id, { ...form, ...range, startDate, tasks: [task] });
      assert.equal(dateKey(created.endDate), dateKey(shift(today, 8)));
      await deleteChallenge(created.id, id);
    }
  });

  const c = await createChallenge(id, { ...form, tasks: [task, { ...task, title: 'Review' }] });
  const stats = () => getOverviewStats(id, today);
  const [group] = await getTodayTasks(id, today);
  const [one, two] = group.tasks;
  assert.equal((await stats()).todayTotalTasks, 2);
  assert.equal((await getHeatmapData(c.id, id, today)).length, 2);
  await t.test('demo setup is repeatable and cannot remove another account', async () => {
    await seedDemo();
    await seedDemo();
    const demo = await prisma.user.findUniqueOrThrow({ where: { clerkId: 'demo_user_001' } });
    assert.equal(await prisma.challenge.count({ where: { userId: demo.id } }), 3);
    assert.equal(await prisma.challenge.count({ where: { userId: id } }), 1);
    await assert.rejects(setTaskCompleted(one.id, demo.id, true), /instance not found/);
  });
  const historical = await prisma.dailyTaskInstance.findFirstOrThrow({ where: { userId: id, date: yesterday } });
  await assert.rejects(setTaskCompleted(historical.id, id, true), /active tasks/);

  await t.test('dashboard HTTP responses and profile validation with a fixture user', async () => {
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => { req.user = { id, today }; next(); });
    app.use('/daily', dailyRoutes);
    app.use('/user', userRoutes);
    app.use(errorHandler);
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    try {
      const address = server.address();
      assert.ok(address && typeof address !== 'string');
      const base = 'http://127.0.0.1:' + address.port;
      const invalid = await fetch(base + '/user/profile', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ timezone: 'Made/Up' }),
      });
      assert.equal(invalid.status, 400);
      const dashboard = z.object({
        tasks: z.array(z.object({ challengeId: z.string() })),
        upcoming: z.array(z.object({ startDate: z.string() })),
        activity: z.array(z.object({ date: z.string().date(), points: z.number(), contributed: z.boolean() })),
        missedDays: z.array(z.object({ date: z.string().date() })),
        stats: z.object({ today: z.string().date(), todayCompletion: z.number() }),
      });
      const getDashboard = async () => dashboard.parse(await (await fetch(base + '/daily')).json());
      const before = await getDashboard();
      assert.equal(before.tasks.length, 1);
      assert.equal(before.stats.today, dateKey(today));
      assert.equal(before.stats.todayCompletion, 0);
      assert.equal(before.missedDays.length, 1);
      const path = base + '/daily/' + one.id;
      const save = (note: string, instance = one.id) => fetch(base + '/daily/' + instance + '/note', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ note }),
      });
      assert.equal((await save('old', historical.id)).status, 404);
      assert.equal((await save('x'.repeat(2001))).status, 400);
      assert.equal((await save(' chapter 3 ')).status, 200);
      const history = async () => z.array(z.object({
        day: z.number(), date: z.string(), tasks: z.array(z.object({
          id: z.string(), status: z.string(), note: z.string().nullable(),
        })),
      })).parse(await (await fetch(base + '/daily/' + c.id + '/history')).json());
      const [current, previous] = await history();
      assert.equal(current.day, 2);
      assert.equal(previous.day, 1);
      assert.equal(previous.date, dateKey(yesterday));
      assert.equal(previous.tasks[0].status, 'Failed');
      assert.equal(previous.tasks[0].note, null);
      assert.equal(current.tasks.find(row => row.id === one.id)?.note, 'chapter 3');
      assert.equal(current.tasks[0].status, 'Pending');
      assert.equal((await fetch(path + '/complete', { method: 'PUT' })).status, 200);
      const after = await getDashboard();
      const done = (await history())[0].tasks.find(row => row.id === one.id);
      assert.equal(done?.status, 'Completed');
      assert.equal(done?.note, 'chapter 3');
      assert.deepEqual(await (await save('  ')).json(), { note: null });
      assert.equal(after.stats.todayCompletion, 50);
      assert.equal(new Date(after.activity[0].date).getUTCDay(), 1);
      assert.deepEqual(after.activity.at(-1), { date: dateKey(today), points: 1, contributed: true });
      assert.equal((await fetch(path + '/uncomplete', { method: 'PUT' })).status, 200);
      assert.equal((await getDashboard()).stats.todayCompletion, 0);
    } finally {
      server.close();
    }
  });

  await t.test('duplicate and concurrent toggles, edits, undo and rollback', async () => {
    await Promise.all([one, one, two].map(i => setTaskCompleted(i.id, id, true)));
    assert.equal((await stats()).productivityScore, 2);
    assert.equal((await stats()).globalStreak, 1);
    assert.equal((await stats()).todayCompletion, 100);
    await updateTask(one.taskBlueprintId, id, { difficulty: 'HARD' });
    await setTaskCompleted(one.id, id, false);
    assert.equal((await stats()).productivityScore, 1);
    await setTaskCompleted(two.id, id, false);
    assert.equal((await stats()).globalStreak, 0);
    await assert.rejects(withUser(id, async tx => {
      await tx.user.update({ where: { id }, data: { productivityScore: 1234 } });
      throw new Error('forced rollback');
    }), /forced rollback/);
    assert.equal((await stats()).productivityScore, 0);
  });

  await t.test('missing yesterday can consume grace exactly once', async () => {
    await prisma.dailyStats.delete({ where: { challengeId_date: { challengeId: c.id, date: yesterday } } });
    assert.equal((await checkMissedDays(id, today))[0].date, dateKey(yesterday));
    await assert.rejects(applyGraceDay(c.id, id, today), /yesterday/);
    const results = await Promise.allSettled([1, 2].map(() => applyGraceDay(c.id, id, yesterday)));
    assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
    assert.equal((await checkMissedDays(id, today)).length, 0);
    await setTaskCompleted(one.id, id, true);
    await setTaskCompleted(two.id, id, true);
    const challenge = () => prisma.challenge.findUniqueOrThrow({ where: { id: c.id } });
    assert.equal((await challenge()).currentStreak, 2);
    const dashboard = await getDashboard(id, today);
    assert.equal(dashboard.stats.globalStreak, 2);
    assert.equal(dashboard.activity.at(-2)?.grace, true);
    assert.equal((await getHistory(id, today, c.id))[1].grace, true);
    const added = await createTask(c.id, id, task);
    assert.equal((await challenge()).currentStreak, 1);
    await deleteTask(added.id, id);
    assert.equal((await challenge()).currentStreak, 2);
  });

  await t.test('strict challenges and consecutive dates cannot use grace', async () => {
    const strict = await createChallenge(id, { ...form, tasks: [task], strict: true });
    assert.equal(strict.graceDaysTotal, 0);
    const overlap = await prisma.dailyTaskInstance.findFirstOrThrow({ where: { challengeId: strict.id, date: yesterday } });
    await prisma.dailyTaskInstance.update({ where: { id: overlap.id }, data: { completed: true } });
    await prisma.user.update({ where: { id }, data: { globalStreak: 0, longestGlobalStreak: 0 } });
    const { readFileSync } = await import('node:fs');
    const repair = readFileSync('prisma/migrations/20261230000000_restore_global_streaks/migration.sql', 'utf8');
    await prisma.$executeRawUnsafe(repair);
    assert.equal((await stats()).globalStreak, 2);
    await prisma.dailyTaskInstance.update({ where: { id: overlap.id }, data: { completed: false } });
    await prisma.$executeRawUnsafe(repair);
    assert.equal((await stats()).globalStreak, 2);
    await assert.rejects(applyGraceDay(strict.id, id, yesterday), /not eligible/);
    assert.equal((await checkMissedDays(id, today)).length, 0);
    await deleteChallenge(strict.id, id);
    const next = await createChallenge(id, { ...form, tasks: [task] });
    const before = shift(today, -2);
    await prisma.dailyStats.create({ data: { challengeId: c.id, date: before, graceDayUsed: true } });
    assert.equal((await checkMissedDays(id, today))[0].consecutive, true);
    await assert.rejects(applyGraceDay(next.id, id, yesterday), /consecutive/);
    await deleteChallenge(next.id, id);
  });

  await t.test('archive persists, stops daily tasks, and deletion reconciles scores', async () => {
    await updateChallenge(c.id, id, { status: 'ARCHIVED' });
    assert.equal((await getTodayTasks(id, today)).length, 0);
    await assert.rejects(setTaskCompleted(one.id, id, false), /active tasks/);
    await deleteChallenge(c.id, id);
    assert.equal((await stats()).productivityScore, 0);
  });

  await t.test('concurrent rollover fills missed days and produces one report', async () => {
    const ended = await prisma.challenge.create({
      data: { userId: id, name: 'Ended', startDate: shift(today, -15), endDate: today,
        taskBlueprints: { create: { ...task, activeFromDate: shift(today, -15) } } },
    });
    await Promise.all([ensureSchedule(id, today), ensureSchedule(id, today)]);
    const [a, b] = await Promise.all([1, 2].map(() => getOrGenerateReport(ended.id, id)));
    assert.equal(a.id, b.id);
    assert.equal(a.totalTasks, 15);
    assert.equal(a.completionRate, 0);
    assert.equal((await getHeatmapData(ended.id, id, today)).length, 15);
    assert.equal((await stats()).productivityScore, 25);
  });
});
