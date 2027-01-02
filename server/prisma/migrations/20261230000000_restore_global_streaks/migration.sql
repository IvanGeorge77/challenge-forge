-- Restore existing grace users without changing points or task completion.
WITH protected AS (
  SELECT c.user_id, s.date FROM daily_stats s
  JOIN challenges c ON c.id = s.challenge_id WHERE s.grace_day_used
), activity AS (
  SELECT * FROM protected
  UNION
  SELECT i.user_id, i.date FROM daily_task_instances i
  JOIN task_blueprints b ON b.id = i.task_blueprint_id
  WHERE i.completed AND b.task_type = 'MANDATORY'
    AND i.user_id IN (SELECT user_id FROM protected)
), numbered AS (
  SELECT a.*, (CURRENT_TIMESTAMP AT TIME ZONE u.timezone)::date AS today,
    a.date - (row_number() OVER (PARTITION BY a.user_id ORDER BY a.date))::int AS series
  FROM activity a JOIN users u ON u.id = a.user_id
  WHERE a.date <= (CURRENT_TIMESTAMP AT TIME ZONE u.timezone)::date
), runs AS (
  SELECT user_id, today, max(date) AS last_day, count(*)::int AS length
  FROM numbered GROUP BY user_id, today, series
), totals AS (
  SELECT user_id, max(length) AS longest,
    coalesce(max(length) FILTER (WHERE last_day >= today - 1), 0) AS current_run
  FROM runs GROUP BY user_id
)
UPDATE users u SET global_streak = t.current_run, longest_global_streak = t.longest
FROM totals t WHERE u.id = t.user_id;
