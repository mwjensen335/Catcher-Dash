import { useState, type FormEvent } from 'react';
import { CatcherFilter, CatcherSelect } from '../components/CatcherSelect';
import { useStore } from '../data/store';
import { SESSION_TYPES, type SessionNote, type SessionType } from '../domain/types';
import { fromLocalDate, localDate, newId } from '../lib/format';

type Draft = Omit<SessionNote, 'id' | 'createdAt'>;

const showDate = (s: string) => fromLocalDate(s).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });

const CONTEXT: Record<SessionType, { label: string; placeholder: string }> = {
  Game: { label: 'Opponent', placeholder: 'e.g. vs. Central, W 4–2' },
  'Live AB': { label: 'Pitchers / hitters', placeholder: 'Who threw, who hit' },
  Bullpen: { label: 'Pitcher', placeholder: 'Who you caught' },
};

const blank = (keep?: Partial<Draft>): Draft => ({
  type: keep?.type ?? 'Game', by: keep?.by ?? 'Catcher', catcher: keep?.catcher ?? '',
  date: localDate(), context: '', thoughts: '', wentWell: '', workOn: '',
});
/** Has the writer typed anything that isn't already in the saved note? */
const unsaved = (d: Draft, saved: SessionNote | null) => (['context', 'thoughts', 'wentWell', 'workOn'] as const).some((k) => d[k].trim() !== (saved?.[k] ?? ''));

export default function SessionNotes() {
  const { sessionNotes, catcher, setCatcher, nameOf, loaded, add, remove: removeItem } = useStore();
  const [draft, setDraft] = useState<Draft>(() => blank({ catcher }));
  const [editing, setEditing] = useState<SessionNote | null>(null);
  const [typeFilter, setTypeFilter] = useState<SessionType | 'All'>('All');
  const [toast, setToast] = useState('');

  const patch = (p: Partial<Draft>) => { setDraft((d) => ({ ...d, ...p })); setToast(''); };
  const reset = () => { setDraft((d) => blank(d)); setEditing(null); };

  const shown = sessionNotes
    .filter((n) => (typeFilter === 'All' || n.type === typeFilter) && (!catcher || n.catcher === catcher))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!draft.thoughts.trim()) return;
    add('note', {
      ...draft,
      context: draft.context.trim(), thoughts: draft.thoughts.trim(), wentWell: draft.wentWell.trim(), workOn: draft.workOn.trim(),
      id: editing?.id ?? newId(), createdAt: editing?.createdAt ?? Date.now(),
    });
    // Don't let an active filter hide the note that was just saved.
    if (typeFilter !== draft.type) setTypeFilter('All');
    if (catcher && catcher !== draft.catcher) setCatcher('');
    setToast(editing ? 'Note updated.' : 'Note added.');
    reset();
  }

  function edit(n: SessionNote) {
    const { id: _id, createdAt: _createdAt, ...fields } = n;
    if (unsaved(draft, editing) && !window.confirm('Discard what you have typed and edit this note instead?')) return;
    setDraft(fields);
    setEditing(n);
    setToast('');
    document.getElementById('snThoughts')?.focus();
  }

  function remove(n: SessionNote) {
    if (!window.confirm(`Delete this ${n.type} note from ${showDate(n.date)}?`)) return;
    removeItem('note', n.id);
    if (editing?.id === n.id) reset();
    setToast('');
  }

  return (
    <section>
      <div className="view-head">
        <div>
          <div className="eyebrow">After the session</div>
          <h1>Session Notes</h1>
          <p>Just finished a game, live AB or bullpen? Write down what you thought while it's fresh. Catchers and coaches can both add notes.</p>
        </div>
      </div>

      <div className="session-notes">
        <form className="panel sn-form" onSubmit={submit}>
          <h2>{editing ? 'Edit note' : 'New note'}</h2>
          <div className="row">
            <div className="seg" role="group" aria-label="Session type">
              {SESSION_TYPES.map((t) => <button key={t} type="button" aria-pressed={draft.type === t} onClick={() => patch({ type: t })}>{t}</button>)}
            </div>
            <div className="seg" role="group" aria-label="Written by">
              {(['Catcher', 'Coach'] as const).map((b) => <button key={b} type="button" aria-pressed={draft.by === b} onClick={() => patch({ by: b })}>{b}</button>)}
            </div>
          </div>
          <div className="sn-pair">
            <div className="field"><label htmlFor="snCatcher">Catcher</label>
              <CatcherSelect id="snCatcher" value={draft.catcher} onChange={(v) => patch({ catcher: v })} /></div>
            <div className="field"><label htmlFor="snDate">Date</label>
              <input id="snDate" type="date" required value={draft.date} onChange={(e) => patch({ date: e.target.value })} /></div>
          </div>
          <div className="field"><label htmlFor="snContext">{CONTEXT[draft.type].label} (optional)</label>
            <input id="snContext" placeholder={CONTEXT[draft.type].placeholder} value={draft.context} onChange={(e) => patch({ context: e.target.value })} /></div>
          <div className="field"><label htmlFor="snThoughts">What did you think?</label>
            <textarea id="snThoughts" rows={6} required placeholder="How it went, pitch calling, the pitchers, anything that stood out…" value={draft.thoughts} onChange={(e) => patch({ thoughts: e.target.value })} /></div>
          <div className="field"><label htmlFor="snWell">Went well (optional)</label>
            <textarea id="snWell" rows={2} value={draft.wentWell} onChange={(e) => patch({ wentWell: e.target.value })} /></div>
          <div className="field"><label htmlFor="snWork">Work on next (optional)</label>
            <textarea id="snWork" rows={2} value={draft.workOn} onChange={(e) => patch({ workOn: e.target.value })} /></div>
          <div className="row">
            <button className="btn primary" type="submit" disabled={!draft.thoughts.trim()}>{editing ? 'Save changes' : 'Save note'}</button>
            {editing && <button className="btn" type="button" onClick={reset}>Cancel</button>}
            <span className="toast" role="status">{toast}</span>
          </div>
        </form>

        <div className="panel">
          <div className="panel-head">
            <h2>Past notes</h2>
            <div className="row">
              <label className="inline-field">Type
                <select className="input" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as SessionType | 'All')}>
                  <option>All</option>{SESSION_TYPES.map((t) => <option key={t}>{t}</option>)}
                </select></label>
              <CatcherFilter />
            </div>
          </div>
          {shown.length === 0 ? (
            <p className="li-sub m0">{!loaded ? 'Loading…' : sessionNotes.length ? 'No notes match these filters.' : 'No notes yet. Your first one will show up here.'}</p>
          ) : (
            <div className="list">
              {shown.map((n) => (
                <article key={n.id} className="sn-entry">
                  <div className="row between">
                    <div className="row"><span className="chip voice">{n.type}</span><b>{showDate(n.date)}</b></div>
                    <div className="row">
                      <button className="btn sm" onClick={() => edit(n)} aria-label={`Edit ${n.type} note from ${showDate(n.date)}`}>Edit</button>
                      <button className="btn sm" onClick={() => remove(n)} aria-label={`Delete ${n.type} note from ${showDate(n.date)}`}>Delete</button>
                    </div>
                  </div>
                  <div className="li-sub">{nameOf(n.catcher)} · Written by {n.by.toLowerCase()}{n.context && ` · ${n.context}`}</div>
                  <p>{n.thoughts}</p>
                  {n.wentWell && <div><span className="chip good">Went well</span><p>{n.wentWell}</p></div>}
                  {n.workOn && <div><span className="chip fix">Work on next</span><p>{n.workOn}</p></div>}
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
