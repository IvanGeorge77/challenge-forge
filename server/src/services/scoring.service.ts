import type { Difficulty, DailyStats } from '@prisma/client';
import { daysBetween } from '../utils/calendar';

const points = { EASY: 1, MEDIUM: 2, HARD: 3 };
export const getPoints = (difficulty: Difficulty) => points[difficulty];

// A day still in progress doesn't break yesterday's streak. Gaps do.
export function streaks(dates: Date[], today: Date) {
  const ordered = [...new Set(dates.filter(d => d <= today).map(Number))].sort((a, b) => a - b);
  let current = 0;
  let longest = 0;
  let previous: Date | undefined;
  let weeks = 0;
  for (const timestamp of ordered) {
    const date = new Date(timestamp);
    current = previous && daysBetween(date, previous) === 1 ? current + 1 : 1;
    if (current % 7 === 0) weeks++;
    longest = Math.max(longest, current);
    previous = date;
  }
  if (!previous || daysBetween(today, previous) > 1) current = 0;
  return { current, longest, weeks };
}

type Day = Pick<DailyStats, 'date' | 'streakContributed' | 'graceDayUsed' | 'score'>;

// Derive awards from history. Retries and undo need no special compensation.
export function challengeTotals(stats: Day[], today: Date, completed: boolean) {
  const perfect = stats.filter(s => s.streakContributed && !s.graceDayUsed);
  const { weeks } = streaks(perfect.map(s => s.date), today);
  const { current, longest } = streaks(
    stats.filter(s => s.streakContributed || s.graceDayUsed).map(s => s.date), today
  );
  const bonus = (longest >= 7 ? 15 : 0) + (longest >= 30 ? 50 : 0)
    + weeks * 10 + (completed ? 25 : 0);
  return {
    currentStreak: current,
    longestStreak: longest,
    score: stats.reduce((sum, s) => sum + s.score, bonus),
  };
}
