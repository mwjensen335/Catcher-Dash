import { Link } from 'react-router-dom';
import { CatcherFilter } from '../components/CatcherSelect';
import { useStore } from '../data/store';
import { dayLabel, metricsOf } from '../domain/metrics';
import { NOTE_LABEL } from '../domain/types';
import { fmt } from '../lib/format';

function Spark({ data, lowerIsBetter }: { data: number[]; lowerIsBetter?: boolean }) {
  if (data.length < 2) return null;
  const min = Math.min(...data), max = Math.max(...data), pad = (max - min) * 0.15 || 0.01;
  const X = (i: number) => 4 + i * (192 / (data.length - 1));
  const Y = (v: number) => 36 - ((v - min + pad) / (max - min + 2 * pad)) * 32;
  const d = data.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join('');
  const last = data[data.length - 1];
  const better = lowerIsBetter ? last <= data[0] : last >= data[0];
  return (
    <svg viewBox="0 0 200 40" preserveAspectRatio="none" aria-hidden="true">
      <line x1={0} x2={200} y1={20} y2={20} stroke="var(--line)" strokeDasharray="2 3" />
      <path d={`${d} L${X(data.length - 1)} 40 L4 40Z`} fill="var(--accent)" fillOpacity={0.1} />
      <path d={d} fill="none" stroke="var(--accent)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
      <circle cx={X(data.length - 1)} cy={Y(last)} r={3.5} fill={better ? 'var(--good)' : 'var(--bad)'} />
    </svg>
  );
}

export default function CatcherPage() {
  const s = useStore();
  const { catcher, setCatcher, catchers, nameOf, loaded, update, remove } = s;
  const mine = <T extends { catcher: string }>(xs: T[]) => xs.filter((x) => !catcher || x.catcher === catcher);
  const clips = mine(s.clips);
  const metrics = metricsOf({ times: mine(s.times), clips, blockReps: mine(s.blockReps), pitches: mine(s.pitches) });
  const notes = clips.flatMap((c) => c.notes.filter((n) => n.k !== 'voice').map((n) => ({ n, c }))).slice(0, 5);
  const sessions = mine(s.sessionNotes).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt).slice(0, 4);
  const saved = [...s.clips, ...s.times, ...s.blockReps, ...s.pitches, ...s.sessionNotes, ...s.lessons].filter((x) => x.catcher === catcher).length;

  const rename = () => {
    const name = window.prompt('New name', nameOf(catcher))?.trim();
    if (name) update('catcher', catcher, (c) => ({ ...c, name }));
  };
  const removeCatcher = () => {
    if (!confirm(`Remove ${nameOf(catcher)} from the list?${saved ? ` Their ${saved} saved item${saved === 1 ? '' : 's'} will stay, marked "No catcher set".` : ''}`)) return;
    remove('catcher', catcher);
    setCatcher('');
  };

  return (
    <section>
      <div className="view-head">
        <div>
          <div className="eyebrow">Catcher</div>
          <h1>{catcher ? nameOf(catcher) : 'Everyone'}</h1>
          <p>{loaded && catchers.length === 0
            ? 'No catchers yet. Add the first one from the Catcher menu.'
            : 'Numbers come from the Times page, the Zone Game, the Blocking Map and throws timed on video.'}</p>
        </div>
        <div className="row">
          <CatcherFilter />
          {catcher && <><button className="btn sm" onClick={rename}>Rename</button><button className="btn sm" onClick={removeCatcher}>Remove</button></>}
        </div>
      </div>
      <div className="ov-grid">
        {metrics.map((m) => {
          const last = m.points[m.points.length - 1];
          return (
            <div className="tile" key={m.label}>
              <div className="eyebrow">{m.label}</div>
              <div className="v num">{last ? <>{last.value.toFixed(m.digits)}<small>{m.unit}</small></> : '—'}</div>
              <div className="sub">{last ? `${m.lowerIsBetter ? 'Best on' : 'On'} ${dayLabel(last.date)} · ${m.count} logged` : `No ${m.noun} yet`}</div>
              <Spark data={m.points.map((p) => p.value)} lowerIsBetter={m.lowerIsBetter} />
            </div>
          );
        })}
      </div>
      <div className="ov-cols">
        <div className="panel"><div className="panel-head"><h2>Session notes</h2><Link className="linkbtn" to="/notes">Add one →</Link></div>
          <div className="list">
            {sessions.length === 0 && <p className="li-sub m0">No session notes yet.</p>}
            {sessions.map((n) => <div key={n.id}><b>{n.type}</b> · {dayLabel(n.date)}<div className="li-sub">{n.thoughts}</div></div>)}
          </div></div>
        <div className="panel"><div className="panel-head"><h2>Latest coach notes</h2></div>
          <div className="list">
            {notes.length === 0 && <p className="li-sub m0">Notes pinned in Rep Review show up here.</p>}
            {notes.map(({ n, c }, i) => (
              <div key={i}><span className={`chip ${n.k}`}>{NOTE_LABEL[n.k]}</span><div className="mt-sm">{n.text}</div><div className="li-sub">{c.title} · {fmt(n.t)}</div></div>
            ))}
          </div></div>
        <div className="panel"><div className="panel-head"><h2>Recent clips</h2><Link className="linkbtn" to="/review">Upload →</Link></div>
          <div className="list">
            {clips.length === 0 && <p className="li-sub m0">No clips yet.</p>}
            {clips.slice(0, 4).map((c) => (
              <div key={c.id}><Link className="linkbtn" to={`/review?clip=${encodeURIComponent(c.id)}`}>{c.title}</Link><div className="li-sub">{c.area} · {c.by} upload · {c.notes.length} note{c.notes.length === 1 ? '' : 's'}</div></div>
            ))}
          </div></div>
      </div>
    </section>
  );
}
