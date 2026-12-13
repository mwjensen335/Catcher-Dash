import { useState, type FormEvent } from 'react';
import { useStore } from '../data/store';
import type { Lesson, Recap } from '../domain/types';
import { shortDate } from '../lib/format';

const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);

/** Filled in after a lesson: how it went, what to keep working on, homework and the clips that were reviewed. */
export function RecapForm({ lesson, onSave, onCancel }: { lesson: Lesson; onSave(r: Recap): void; onCancel(): void }) {
  const { clips } = useStore();
  const r = lesson.recap;
  const [summary, setSummary] = useState(r?.summary ?? '');
  const [wins, setWins] = useState(r?.wins.join('\n') ?? '');
  const [workOns, setWorkOns] = useState(r?.workOns.join('\n') ?? '');
  const [homework, setHomework] = useState(r?.homework.map((h) => h.text).join('\n') ?? '');
  const [clipIds, setClipIds] = useState(r?.clipIds ?? []);
  const choices = clips.filter((c) => clipIds.includes(c.id) || !lesson.catcher || c.catcher === lesson.catcher).slice(0, 12);

  function submit(e: FormEvent) {
    e.preventDefault();
    const done = new Set(r?.homework.filter((h) => h.done).map((h) => h.text));
    onSave({ summary: summary.trim(), wins: lines(wins), workOns: lines(workOns), clipIds, homework: lines(homework).map((text) => ({ text, done: done.has(text) })) });
  }

  return (
    <form className="panel lp-form" onSubmit={submit}>
      <div className="panel-head">
        <h2>Lesson recap</h2>
        <span className="li-sub">{lesson.focus} · {shortDate(lesson.start.getTime())}</span>
      </div>
      <div className="lp-grid">
        <div className="field lp-wide"><label htmlFor="rcSummary">How did it go?</label>
          <textarea id="rcSummary" rows={3} required value={summary} onChange={(e) => setSummary(e.target.value)} /></div>
        <div className="field"><label htmlFor="rcWins">Went well (one per line)</label>
          <textarea id="rcWins" rows={4} value={wins} onChange={(e) => setWins(e.target.value)} /></div>
        <div className="field"><label htmlFor="rcWork">Keep working on (one per line)</label>
          <textarea id="rcWork" rows={4} value={workOns} onChange={(e) => setWorkOns(e.target.value)} /></div>
        <div className="field"><label htmlFor="rcHome">Homework (one per line)</label>
          <textarea id="rcHome" rows={4} value={homework} onChange={(e) => setHomework(e.target.value)} /></div>
      </div>
      {choices.length > 0 && (
        <>
          <div className="eyebrow mt mb">Clips reviewed</div>
          <div className="row">
            {choices.map((c) => (
              <label key={c.id} className="check"><input type="checkbox" checked={clipIds.includes(c.id)}
                onChange={() => setClipIds((ids) => (ids.includes(c.id) ? ids.filter((x) => x !== c.id) : [...ids, c.id]))} /> {c.title} ({shortDate(c.createdAt)})</label>
            ))}
          </div>
        </>
      )}
      <div className="row mt lp-foot">
        <button type="button" className="btn" onClick={onCancel}>Cancel</button>
        <button type="submit" className="btn primary">Save recap</button>
      </div>
    </form>
  );
}
