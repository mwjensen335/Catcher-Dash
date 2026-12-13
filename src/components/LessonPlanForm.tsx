import { useState, type FormEvent } from 'react';
import { CatcherSelect } from './CatcherSelect';
import { useStore } from '../data/store';
import { AREAS, type Area, type Lesson, type PlanItem } from '../domain/types';
import { localDate, newId } from '../lib/format';

const TOOLS: { to: string; label: string }[] = [
  { to: '', label: 'No tool' }, { to: '/review', label: 'Rep Review' }, { to: '/zone', label: 'Zone Game' }, { to: '/blocking', label: 'Blocking Map' },
];

interface DrillDraft { key: string; drill: string; area: Area; min: string; detail: string; to: string; done?: boolean }
const blankDrill = (area: Area): DrillDraft => ({ key: newId(), drill: '', area, min: '10', detail: '', to: '' });

/** A coach writes a lesson plan: when, where, the goal and the drills in order. */
export function LessonPlanForm({ initial, onSave, onCancel }: { initial?: Lesson; onSave(l: Lesson): void; onCancel(): void }) {
  const { catcher: picked, lessons } = useStore();
  const latest = [...lessons].sort((a, b) => b.createdAt - a.createdAt)[0];
  const [catcher, setCatcher] = useState(initial?.catcher ?? picked);
  // Coach and place rarely change, so start from the last plan written.
  const [coach, setCoach] = useState(initial?.coach ?? latest?.coach ?? '');
  const [date, setDate] = useState(() => localDate(initial?.start));
  const [time, setTime] = useState(() => (initial ? `${String(initial.start.getHours()).padStart(2, '0')}:${String(initial.start.getMinutes()).padStart(2, '0')}` : ''));
  const [location, setLocation] = useState(initial?.location ?? latest?.location ?? '');
  const [focus, setFocus] = useState<Area>(initial?.focus ?? 'Receiving');
  const [goal, setGoal] = useState(initial?.goal ?? '');
  const [drills, setDrills] = useState<DrillDraft[]>(() => (initial?.plan.length
    ? initial.plan.map((d) => ({ key: newId(), drill: d.drill, area: d.area, min: String(d.min), detail: d.detail, to: d.to ?? '', done: d.done }))
    : [blankDrill('Receiving')]));
  const drillNames = [...new Set(lessons.flatMap((l) => l.plan.map((d) => d.drill)))];
  const [error, setError] = useState('');

  const patchDrill = (key: string, p: Partial<DrillDraft>) => setDrills((ds) => ds.map((d) => (d.key === key ? { ...d, ...p } : d)));
  const move = (i: number, dir: -1 | 1) => setDrills((ds) => {
    const j = i + dir; if (j < 0 || j >= ds.length) return ds;
    const n = [...ds]; [n[i], n[j]] = [n[j], n[i]]; return n;
  });
  const minutesOf = (d: DrillDraft) => Math.max(0, Math.round(+d.min || 0));
  const total = drills.filter((d) => d.drill.trim()).reduce((s, d) => s + minutesOf(d), 0);

  function submit(e: FormEvent) {
    e.preventDefault();
    const plan: PlanItem[] = drills.filter((d) => d.drill.trim()).map((d) => ({
      min: minutesOf(d), area: d.area, drill: d.drill.trim(), detail: d.detail.trim(), ...(d.to ? { to: d.to } : {}), ...(d.done ? { done: true } : {}),
    }));
    if (!goal.trim()) { setError('Add a goal for the lesson.'); return; }
    if (!plan.length) { setError('Add at least one drill.'); return; }
    const start = new Date(`${date}T${time || '00:00'}`);
    if (Number.isNaN(start.getTime())) { setError('Pick a date and time.'); return; }
    onSave({
      ...initial, id: initial?.id ?? newId(), catcher, coach: coach.trim(), start, minutes: total || 60, location: location.trim(),
      focus, goal: goal.trim(), plan, createdAt: initial?.createdAt ?? Date.now(),
    });
  }

  return (
    <form className="panel lp-form" onSubmit={submit}>
      <div className="panel-head">
        <h2>{initial ? 'Edit lesson plan' : 'New lesson plan'}</h2>
        <span className="li-sub num">{plan(drills)} · {total} min</span>
      </div>

      <div className="lp-grid">
        <div className="field"><label htmlFor="lpCatcher">Catcher</label>
          <CatcherSelect id="lpCatcher" value={catcher} onChange={setCatcher} /></div>
        <div className="field"><label htmlFor="lpCoach">Coach</label>
          <input id="lpCoach" value={coach} onChange={(e) => setCoach(e.target.value)} /></div>
        <div className="field"><label htmlFor="lpDate">Date</label>
          <input id="lpDate" type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></div>
        <div className="field"><label htmlFor="lpTime">Time</label>
          <input id="lpTime" type="time" required value={time} onChange={(e) => setTime(e.target.value)} /></div>
        <div className="field"><label htmlFor="lpFocus">Focus</label>
          <select id="lpFocus" value={focus} onChange={(e) => setFocus(e.target.value as Area)}>{AREAS.map((a) => <option key={a}>{a}</option>)}</select></div>
        <div className="field"><label htmlFor="lpWhere">Location</label>
          <input id="lpWhere" value={location} onChange={(e) => setLocation(e.target.value)} /></div>
        <div className="field lp-wide"><label htmlFor="lpGoal">Goal for the lesson</label>
          <textarea id="lpGoal" rows={2} placeholder="The one thing to get better at" value={goal} onChange={(e) => { setGoal(e.target.value); setError(''); }} /></div>
      </div>

      <div className="eyebrow mt mb">Drills, in order</div>
      <ol className="lp-drills">
        {drills.map((d, i) => (
          <li key={d.key} className="lp-drill">
            <span className="lp-num num">{i + 1}</span>
            <div className="lp-drill-fields">
              <div className="field lp-name"><label htmlFor={`lpD${d.key}`}>Drill</label>
                <input id={`lpD${d.key}`} list="lpDrillNames" placeholder="Drill name" value={d.drill} onChange={(e) => { patchDrill(d.key, { drill: e.target.value }); setError(''); }} /></div>
              <div className="field"><label htmlFor={`lpA${d.key}`}>Skill area</label>
                <select id={`lpA${d.key}`} value={d.area} onChange={(e) => patchDrill(d.key, { area: e.target.value as Area })}>{AREAS.map((a) => <option key={a}>{a}</option>)}</select></div>
              <div className="field lp-min"><label htmlFor={`lpM${d.key}`}>Minutes</label>
                <input id={`lpM${d.key}`} type="number" min={0} max={240} step={5} value={d.min} onChange={(e) => patchDrill(d.key, { min: e.target.value })} /></div>
              <div className="field"><label htmlFor={`lpT${d.key}`}>Use tool</label>
                <select id={`lpT${d.key}`} value={d.to} onChange={(e) => patchDrill(d.key, { to: e.target.value })}>{TOOLS.map((t) => <option key={t.to} value={t.to}>{t.label}</option>)}</select></div>
              <div className="field lp-wide"><label htmlFor={`lpX${d.key}`}>Details</label>
                <input id={`lpX${d.key}`} placeholder="Sets, reps, what to look for" value={d.detail} onChange={(e) => patchDrill(d.key, { detail: e.target.value })} /></div>
            </div>
            <div className="lp-drill-actions">
              <button type="button" className="btn sm" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move drill ${i + 1} up`}>↑</button>
              <button type="button" className="btn sm" onClick={() => move(i, 1)} disabled={i === drills.length - 1} aria-label={`Move drill ${i + 1} down`}>↓</button>
              <button type="button" className="btn sm" onClick={() => setDrills((ds) => ds.filter((x) => x.key !== d.key))} disabled={drills.length === 1} aria-label={`Remove drill ${i + 1}`}>✕</button>
            </div>
          </li>
        ))}
      </ol>
      <datalist id="lpDrillNames">{drillNames.map((d) => <option key={d}>{d}</option>)}</datalist>
      <button type="button" className="btn sm mt" onClick={() => setDrills((ds) => [...ds, blankDrill(focus)])}>+ Add drill</button>

      {error && <div className="error mt">{error}</div>}
      <div className="row mt lp-foot">
        <button type="button" className="btn" onClick={onCancel}>Cancel</button>
        <button type="submit" className="btn primary">{initial ? 'Save changes' : 'Save lesson plan'}</button>
      </div>
    </form>
  );
}

const plan = (ds: DrillDraft[]) => {
  const n = ds.filter((d) => d.drill.trim()).length;
  return `${n} drill${n === 1 ? '' : 's'}`;
};
