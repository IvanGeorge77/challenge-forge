// Calendar dates are represented as UTC midnight, matching PostgreSQL DATE.
// Only real instants (such as the current time) are converted through a zone.
const DAY = 86_400_000;

export function validZone(zone: string) {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

export function calendarDay(zone: string, now = new Date()) {
  const timeZone = validZone(zone) ? zone : 'UTC';
  const key = new Intl.DateTimeFormat('sv-SE', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
  return new Date(key + 'T00:00:00Z');
}

export const shift = (date: Date, days: number) => new Date(date.getTime() + days * DAY);
// Older installations wrote server-local midnight into timestamp fields.
// Round boundaries to the first UTC date key that satisfies start <= day < end.
const boundary = (date: Date) => Math.ceil(date.getTime() / DAY);
export const daysBetween = (end: Date, start: Date) => boundary(end) - boundary(start);
export const dateKey = (date: Date) => date.toISOString().slice(0, 10);

export function daysUntil(start: Date, endExclusive: Date) {
  const days: Date[] = [];
  for (let date = new Date(boundary(start) * DAY); date < endExclusive; date = shift(date, 1)) days.push(date);
  return days;
}
