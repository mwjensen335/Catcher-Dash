import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { CatcherFilter, CatcherSelect } from '../components/CatcherSelect';
import { useStore } from '../data/store';
import { allTimes, dayLabel } from '../domain/metrics';
import { timingOf } from '../domain/timing';
import { TIME_KINDS, type TimeKind } from '../domain/types';
import { localDate, newId } from '../lib/format';

/** Times typed in by hand, next to the ones measured on video in Rep Review. */
export default function Times() {
  const { times: all, clips: allClips, catcher: picked, nameOf, loaded, add, remove } = useStore();
  const times = all.filter((t) => !picked || t.catcher === picked);
  const clips = allClips.filter((c) => !picked || c.catcher === picked);
  const [catcher, setCatcher] = useState(picked);
  useEffect(() => setCatcher(picked), [picked]);
  const [kind, setKind] = useState<TimeKind>('Pop time to 2B');
  const [seconds, setSeconds] = useState('');
  const [date, setDate] = useState(() => localDate());
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState<{ text: string; bad?: boolean }>({ text: '' });

  const everything = allTimes(times, clips);
  const onVideo = clips.map((c) => ({ c, t: timingOf(c) })).filter(({ t }) => t.pop != null || t.ex != null);

  function submit(e: FormEvent) {
    e.preventDefault();
    const v = Number(seconds.replace(',', '.'));
    if (!(v > 0 && v < 60)) { setMsg({ text: 'Enter the time in seconds, like 2.05.', bad: true }); return; }
    add('time', { id: newId(), catcher, kind, seconds: v, date, note: note.trim(), createdAt: Date.now() });
    setMsg({ text: `${kind}: ${v.toFixed(2)} s added.` });
    setSeconds(''); setNote('');
    document.getElementById('tmSec')?.focus();
  }

  return (
    <section>
      <div className="view-head">
        <div>
          <div className="eyebrow">Throwing · Stopwatch and video</div>
          <h1>Times</h1>
          <p>Type in pop and exchange times as you get them. Throws timed on video in Rep Review are added on their own.</p>
        </div>
        <CatcherFilter />
      </div>
      <div className="session-notes">
        <form className="panel sn-form" onSubmit={submit}>
          <h2>Add a time</h2>
          <div className="sn-pair">
            <div className="field"><label htmlFor="tmCatcher">Catcher</label><CatcherSelect id="tmCatcher" value={catcher} onChange={setCatcher} /></div>
            <div className="field"><label htmlFor="tmDate">Date</label><input id="tmDate" type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></div>
            <div className="field"><label htmlFor="tmKind">What was timed</label>
              <select id="tmKind" value={kind} onChange={(e) => setKind(e.target.value as TimeKind)}>{TIME_KINDS.map((k) => <option key={k}>{k}</option>)}</select></div>
            <div className="field"><label htmlFor="tmSec">Seconds</label>
              <input id="tmSec" inputMode="decimal" autoComplete="off" placeholder="0.00" value={seconds} onChange={(e) => { setSeconds(e.target.value); setMsg({ text: '' }); }} /></div>
          </div>
          <div className="field"><label htmlFor="tmNote">Note (optional)</label><input id="tmNote" value={note} onChange={(e) => setNote(e.target.value)} /></div>
          <div className="row"><button className="btn primary" type="submit">Add time</button><span className={msg.bad ? 'error' : 'toast'} role="status">{msg.text}</span></div>
        </form>

        <div className="side">
          <div className="panel">
            <div className="panel-head"><h2>Best</h2><span className="eyebrow">{picked ? nameOf(picked) : 'Everyone'}</span></div>
            <div className="timing">
              {TIME_KINDS.filter((k) => k !== 'Other').map((k) => {
                const xs = everything.filter((t) => t.kind === k).map((t) => t.seconds);
                return <div className="stat" key={k}><div className="k">{k}</div><div className="v num">{xs.length ? <>{Math.min(...xs).toFixed(2)}<small>s</small></> : '—'}</div></div>;
              })}
            </div>
          </div>
          <div className="panel">
            <div className="panel-head"><h2>Typed in</h2><span className="li-sub">{times.length}</span></div>
            {times.length === 0 ? <p className="li-sub m0">{loaded ? 'No times yet.' : 'Loading…'}</p> : (
              <div className="list">
                {times.map((t) => (
                  <div key={t.id} className="time-row">
                    <b className="big num">{t.seconds.toFixed(2)}<small>s</small></b>
                    <div className="grow"><b>{t.kind}</b><div className="li-sub">{[dayLabel(t.date), nameOf(t.catcher), t.note].filter(Boolean).join(' · ')}</div></div>
                    <button className="btn sm" aria-label={`Delete ${t.kind} of ${t.seconds.toFixed(2)} seconds`} onClick={() => { if (confirm(`Delete this ${t.seconds.toFixed(2)} s time?`)) remove('time', t.id); }}>Delete</button>
                  </div>
                ))}
              </div>
            )}
          </div>
          {onVideo.length > 0 && (
            <div className="panel">
              <div className="panel-head"><h2>From video</h2><span className="li-sub">{onVideo.length}</span></div>
              <div className="list">
                {onVideo.map(({ c, t }) => (
                  <div key={c.id}><Link className="linkbtn" to={`/review?clip=${c.id}`}>{c.title}</Link>
                    <div className="li-sub num">{[t.pop != null && `Pop ${t.pop.toFixed(2)} s`, t.ex != null && `Exchange ${t.ex.toFixed(2)} s`, nameOf(c.catcher)].filter(Boolean).join(' · ')}</div></div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
