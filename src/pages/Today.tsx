import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CatcherFilter } from '../components/CatcherSelect';
import { Icon } from '../components/Icon';
import { LessonPlanForm } from '../components/LessonPlanForm';
import { RecapForm } from '../components/RecapForm';
import { useStore } from '../data/store';
import { dayLabel, metricsOf, type Metric } from '../domain/metrics';
import type { Lesson, Recap } from '../domain/types';

const DAY = 86_400_000;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const daysFromToday = (d: Date) => Math.round((startOfDay(d) - startOfDay(new Date())) / DAY);
const timeOf = (d: Date) => d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const dateOf = (d: Date) => d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
function relDay(d: Date) {
  const n = daysFromToday(d);
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n === -1) return 'Yesterday';
  return n > 0 ? `In ${n} days` : `${-n} days ago`;
}
function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

const TOOL_NAME: Record<string, string> = { '/blocking': 'Blocking Map', '/zone': 'Zone Game', '/review': 'Rep Review' };

function ProgressRow({ m }: { m: Metric }) {
  const first = m.points[0], last = m.points[m.points.length - 1];
  const delta = last.value - first.value;
  const better = m.lowerIsBetter ? delta < 0 : delta > 0;
  const f = (v: number) => v.toFixed(m.digits);
  const same = f(first.value) === f(last.value);
  return (
    <div className="prog">
      <div className="grow">
        <b>{m.label}</b>
        <div className="li-sub">since {dayLabel(first.date)}</div>
      </div>
      <div className="prog-vals num">
        <span className="from">{f(first.value)}</span>
        <span aria-hidden="true">→</span>
        <b>{f(last.value)}<small>{m.unit}</small></b>
      </div>
      <span className={`delta ${same ? '' : better ? 'up' : 'down'}`}>
        {same ? 'Same' : `${delta > 0 ? '+' : '−'}${f(Math.abs(delta))}${m.unit}`}
      </span>
    </div>
  );
}

export default function Today() {
  const store = useStore();
  const { loaded, catcher, nameOf, clips, add, update, remove: removeItem } = store;
  const mine = <T extends { catcher: string }>(xs: T[]) => xs.filter((x) => !catcher || x.catcher === catcher);
  /** The open form: a new or edited plan, or the recap of a lesson. */
  const [form, setForm] = useState<{ kind: 'plan'; lesson?: Lesson } | { kind: 'recap'; lesson: Lesson } | null>(null);
  const [toast, setToast] = useState('');

  const lessons = mine(store.lessons); // oldest first
  const todays = lessons.filter((l) => daysFromToday(l.start) === 0);
  const upcoming = lessons.filter((l) => daysFromToday(l.start) > 0);
  const past = lessons.filter((l) => daysFromToday(l.start) < 0).reverse();
  const last = [...lessons].reverse().find((l) => l.recap && daysFromToday(l.start) <= 0) ?? null;
  const reviewed = clips.filter((c) => last?.recap?.clipIds.includes(c.id));
  const next = upcoming[0];
  const progress = metricsOf({ times: mine(store.times), clips: mine(clips), blockReps: mine(store.blockReps), pitches: mine(store.pitches) }).filter((m) => m.points.length > 1);

  const open = (f: NonNullable<typeof form>) => { setForm(f); setToast(''); window.scrollTo({ top: 0 }); };
  const save = (l: Lesson) => {
    // Someone may have added a recap while the plan was open; keep theirs.
    if (form?.lesson) update('lesson', l.id, (cur) => ({ ...l, recap: cur.recap })); else add('lesson', l);
    setForm(null);
    const n = daysFromToday(l.start);
    setToast(n === 0 ? "Lesson plan saved. It's on today's plan." : `Lesson plan saved for ${dateOf(l.start)}.`);
  };
  const saveRecap = (id: string, recap: Recap) => { update('lesson', id, (l) => ({ ...l, recap })); setForm(null); setToast('Recap saved.'); };
  const remove = (l: Lesson) => {
    if (!confirm(`Remove the ${l.focus.toLowerCase()} lesson on ${dateOf(l.start)} for everyone?`)) return;
    removeItem('lesson', l.id);
    setToast('Lesson removed.');
  };
  const toggleDrill = (l: Lesson, i: number) => {
    const done = !l.plan[i].done;
    update('lesson', l.id, (x) => ({ ...x, plan: x.plan.map((p, j) => (j === i ? { ...p, done } : p)) }));
  };
  const toggleHomework = (l: Lesson, i: number) => {
    const done = !l.recap?.homework[i].done;
    update('lesson', l.id, (x) => (x.recap ? { ...x, recap: { ...x.recap, homework: x.recap.homework.map((h, j) => (j === i ? { ...h, done } : h)) } } : x));
  };
  const actions: Actions = { onEdit: (l) => open({ kind: 'plan', lesson: l }), onRecap: (l) => open({ kind: 'recap', lesson: l }), onRemove: remove };

  return (
    <section>
      <div className="hero">
        <div>
          <div className="eyebrow">{dateOf(new Date())}</div>
          <h1>{greeting()}, Alex.</h1>
          <p>
            {!loaded ? 'Loading…'
              : todays.length === 1 ? <>Today is a <b>{todays[0].focus.toLowerCase()}</b> lesson at <b>{timeOf(todays[0].start)}</b>{todays[0].catcher && <> for {nameOf(todays[0].catcher)}</>}. Here's the plan.</>
                : todays.length > 1 ? <>There are <b>{todays.length} lessons</b> today, starting at <b>{timeOf(todays[0].start)}</b>.</>
                  : next ? <>No lesson today. Next up: <b>{next.focus.toLowerCase()}</b>, {dateOf(next.start)} at {timeOf(next.start)}.</>
                    : <>No lessons on the schedule yet. Add the first one to get started.</>}
          </p>
        </div>
        <div className="hero-side">
          {!form && <button className="btn primary" onClick={() => open({ kind: 'plan' })}>+ New lesson plan</button>}
          <CatcherFilter />
        </div>
      </div>

      {form?.kind === 'plan' && <LessonPlanForm key={form.lesson?.id ?? 'new'} initial={form.lesson} onSave={save} onCancel={() => setForm(null)} />}
      {form?.kind === 'recap' && <RecapForm key={form.lesson.id} lesson={form.lesson} onSave={(r) => saveRecap(form.lesson.id, r)} onCancel={() => setForm(null)} />}
      {toast && <div className="toast-line" role="status">{toast}</div>}

      <div className="today-grid">
        {/* ---------- Today's plans ---------- */}
        <div className="side">
          {todays.length === 0 && (
            <div className="panel"><div className="panel-head"><h2>Today's plan</h2></div><p className="li-sub m0">{loaded ? 'Nothing planned for today.' : 'Loading…'}</p></div>
          )}
          {todays.map((l) => (
            <div className="panel" key={l.id}>
              <div className="panel-head">
                <div>
                  <h2>{todays.length > 1 ? `${timeOf(l.start)} · ${l.focus}` : "Today's plan"}</h2>
                  <div className="li-sub">{[timeOf(l.start), `${l.minutes} min`, l.catcher && nameOf(l.catcher), l.coach && `Coach: ${l.coach}`, l.location].filter(Boolean).join(' · ')}</div>
                </div>
                <div className="row">
                  <span className="li-sub num">{l.plan.filter((p) => p.done).length} of {l.plan.length} done</span>
                  <LessonActions l={l} {...actions} />
                </div>
              </div>
              <div className="goal"><span className="eyebrow accent">Goal</span><p>{l.goal}</p></div>
              <ol className="plan">
                {l.plan.map((p, i) => (
                  <li key={i} className={p.done ? 'done' : ''}>
                    <label className="plan-check">
                      <input type="checkbox" checked={!!p.done} onChange={() => toggleDrill(l, i)} aria-label={`Mark ${p.drill} done`} />
                    </label>
                    <div className="grow">
                      <div className="row"><b>{p.drill}</b><span className="chip note">{p.area}</span></div>
                      <div className="li-sub">{p.detail}</div>
                      {p.to && TOOL_NAME[p.to] && <Link className="linkbtn" to={p.to}>Open {TOOL_NAME[p.to]} →</Link>}
                    </div>
                    <span className="plan-min num">{p.min}<small>min</small></span>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>

        {/* ---------- Improvement ---------- */}
        <div className="side">
          <div className="panel">
            <div className="panel-head"><h2>Progress</h2></div>
            {progress.length
              ? <div className="list">{progress.map((m) => <ProgressRow key={m.label} m={m} />)}</div>
              : <p className="li-sub m0">Log times, pitches or blocks on two different days and the change shows up here.</p>}
            <Link className="linkbtn mt" to="/catcher" style={{ display: 'inline-block' }}>See all numbers →</Link>
          </div>

          {last?.recap && last.recap.homework.length > 0 && (
            <div className="panel">
              <div className="panel-head"><h2>Homework</h2><span className="li-sub">from {dateOf(last.start)}</span></div>
              <div className="list">
                {last.recap.homework.map((h, i) => (
                  <label key={i} className={`hw ${h.done ? 'done' : ''}`}>
                    <input type="checkbox" checked={h.done} onChange={() => toggleHomework(last, i)} />
                    <span>{h.text}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ---------- Last session ---------- */}
      {last?.recap && (
        <div className="panel mt">
          <div className="panel-head">
            <div>
              <h2>Last session</h2>
              <div className="li-sub">{[dateOf(last.start), last.focus, last.catcher && nameOf(last.catcher), last.coach].filter(Boolean).join(' · ')}</div>
            </div>
            <span className="li-sub">{relDay(last.start)}</span>
          </div>
          <p className="recap-summary">{last.recap.summary}</p>
          <div className="recap-cols">
            {last.recap.wins.length > 0 && (
              <div>
                <div className="eyebrow mb">Went well</div>
                <ul className="ticks good">{last.recap.wins.map((w, i) => <li key={i}>{w}</li>)}</ul>
              </div>
            )}
            {last.recap.workOns.length > 0 && (
              <div>
                <div className="eyebrow mb">Keep working on</div>
                <ul className="ticks fix">{last.recap.workOns.map((w, i) => <li key={i}>{w}</li>)}</ul>
              </div>
            )}
            {reviewed.length > 0 && (
              <div>
                <div className="eyebrow mb">Clips reviewed</div>
                <div className="list">
                  {reviewed.map((c) => (
                    <Link key={c.id} className="clip-link" to={`/review?clip=${encodeURIComponent(c.id)}`}>
                      <span className="thumb"><Icon name="play" /></span>
                      <span className="grow"><b>{c.title}</b><span className="li-sub">Watch with coach notes</span></span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ---------- Schedule ---------- */}
      <div className="two mt">
        <LessonList title="Coming up" lessons={upcoming} empty="Nothing scheduled yet." {...actions} />
        <LessonList title="Past lessons" lessons={past} empty="No past lessons yet." showRecap {...actions} />
      </div>
    </section>
  );
}

interface Actions { onEdit(l: Lesson): void; onRecap(l: Lesson): void; onRemove(l: Lesson): void }

function LessonActions({ l, onEdit, onRecap, onRemove }: { l: Lesson } & Actions) {
  const what = `${l.focus} lesson on ${dateOf(l.start)}`;
  return (
    <div className="row lesson-actions">
      {daysFromToday(l.start) <= 0 && <button className="btn sm" onClick={() => onRecap(l)} aria-label={`${l.recap ? 'Edit' : 'Add'} recap for ${what}`}>{l.recap ? 'Edit recap' : 'Add recap'}</button>}
      <button className="btn sm" onClick={() => onEdit(l)} aria-label={`Edit ${what}`}>Edit</button>
      <button className="btn sm" onClick={() => onRemove(l)} aria-label={`Remove ${what}`}>Remove</button>
    </div>
  );
}

function LessonList({ title, lessons, empty, showRecap, ...actions }: { title: string; lessons: Lesson[]; empty: string; showRecap?: boolean } & Actions) {
  const { nameOf } = useStore();
  return (
    <div className="panel">
      <div className="panel-head"><h2>{title}</h2><span className="li-sub">{lessons.length}</span></div>
      {lessons.length === 0 ? <p className="li-sub m0">{empty}</p> : (
        <div className="list">
          {lessons.map((l) => (
            <div key={l.id} className="lesson-row">
              <div className="cal"><span>{l.start.toLocaleDateString(undefined, { month: 'short' })}</span><b className="num">{l.start.getDate()}</b></div>
              <div className="grow">
                <div className="row"><b>{l.focus}</b><span className="li-sub">{relDay(l.start)} · {timeOf(l.start)}</span></div>
                <div className="li-sub">{(showRecap && l.recap?.summary) || l.goal}</div>
                <div className="li-sub">{[l.catcher && nameOf(l.catcher), `${l.plan.length} drill${l.plan.length === 1 ? '' : 's'}`, `${l.minutes} min`, l.location].filter(Boolean).join(' · ')}</div>
                <LessonActions l={l} {...actions} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
