import { blocked } from './blocking';
import { timingOf } from './timing';
import type { BlockRep, Clip, Pitch, TimeEntry } from './types';
import { region } from './zone';
import { fromLocalDate, localDate } from '../lib/format';

/** One number tracked over time, with one point per day that has data. */
export interface Metric { label: string; unit: string; digits: number; lowerIsBetter?: boolean; points: { date: string; value: number }[]; count: number; noun: string }

/** Every pop/exchange time, typed in or measured on video. */
export function allTimes(times: TimeEntry[], clips: Clip[]): { kind: TimeEntry['kind']; seconds: number; date: string }[] {
  return [
    ...times,
    ...clips.flatMap((c) => {
      const t = timingOf(c), date = localDate(new Date(c.createdAt));
      return [
        ...(t.pop != null ? [{ kind: 'Pop time to 2B' as const, seconds: t.pop, date }] : []),
        ...(t.ex != null ? [{ kind: 'Exchange' as const, seconds: t.ex, date }] : []),
      ];
    }),
  ];
}

function byDay<T>(xs: T[], dateOf: (x: T) => string, value: (day: T[]) => number) {
  const days = new Map<string, T[]>();
  for (const x of xs) { const d = dateOf(x); days.set(d, [...(days.get(d) ?? []), x]); }
  return [...days].sort(([a], [b]) => a.localeCompare(b)).map(([date, day]) => ({ date, value: value(day) }));
}

export function metricsOf(d: { times: TimeEntry[]; clips: Clip[]; blockReps: BlockRep[]; pitches: Pitch[] }): Metric[] {
  const t = allTimes(d.times, d.clips);
  const best = (kind: TimeEntry['kind']) => {
    const xs = t.filter((x) => x.kind === kind);
    return { points: byDay(xs, (x) => x.date, (day) => Math.min(...day.map((x) => x.seconds))), count: xs.length };
  };
  const edge = d.pitches.filter((p) => ['edge', 'shadowOut'].includes(region(p)));
  const at = (x: { at: number }) => localDate(new Date(x.at));
  const share = (n: number, of: number) => (n / of) * 100;
  return [
    { label: 'Pop time to 2B', unit: 's', digits: 2, lowerIsBetter: true, noun: 'times', ...best('Pop time to 2B') },
    { label: 'Exchange', unit: 's', digits: 2, lowerIsBetter: true, noun: 'times', ...best('Exchange') },
    { label: 'Block rate', unit: '%', digits: 0, noun: 'reps', count: d.blockReps.length, points: byDay(d.blockReps, at, (r) => share(r.filter(blocked).length, r.length)) },
    { label: 'Edge strike rate', unit: '%', digits: 0, noun: 'edge pitches', count: edge.length, points: byDay(edge, at, (r) => share(r.filter((p) => p.call === 'S').length, r.length)) },
  ];
}

export const dayLabel = (date: string) => fromLocalDate(date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/** Splits reps into rounds of `size` in the order they were logged. The last one is still in progress. */
export function rounds<T>(reps: T[], size: number, score: (x: T) => number) {
  const done = Math.floor(reps.length / size);
  const total = (xs: T[]) => xs.reduce((a, x) => a + score(x), 0);
  const finished = Array.from({ length: done }, (_, i) => total(reps.slice(i * size, (i + 1) * size)));
  const current = reps.slice(done * size);
  return { current, score: total(current), best: finished.length ? Math.max(...finished) : null };
}
