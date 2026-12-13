/** 0:03.42 */
export function fmt(t: number): string {
  t = Math.max(0, t || 0);
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

export const pct = (v: number | null) => (v == null ? '—' : `${Math.round(v * 100)}%`);

/** Nov 14 */
export const shortDate = (ms: number) => new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/** A date as YYYY-MM-DD in local time (toISOString would roll over to tomorrow in the evening). */
export function localDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export const fromLocalDate = (s: string) => new Date(`${s}T00:00`);

export const newId = () => crypto.randomUUID();
