import { useStore } from '../data/store';
import { newId } from '../lib/format';

const ADD = '__add';

/** Catcher dropdown with "Add a catcher" built in, so the list grows as people use the app. */
export function CatcherSelect({ value, onChange, emptyLabel = 'Not set', id, className }: { value: string; onChange(id: string): void; emptyLabel?: string; id?: string; className?: string }) {
  const { catchers, add } = useStore();
  const pick = (v: string) => {
    if (v !== ADD) return onChange(v);
    const name = window.prompt("Catcher's name")?.trim();
    if (!name) return;
    const have = catchers.find((c) => c.name.toLowerCase() === name.toLowerCase());
    if (have) return onChange(have.id);
    const c = { id: newId(), name, createdAt: Date.now() };
    add('catcher', c);
    onChange(c.id);
  };
  return (
    <select id={id} className={className} value={value} onChange={(e) => pick(e.target.value)}>
      <option value="">{emptyLabel}</option>
      {catchers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      <option value={ADD}>+ Add a catcher…</option>
    </select>
  );
}

/** Page-level filter: the same choice follows you from page to page. */
export function CatcherFilter() {
  const { catcher, setCatcher } = useStore();
  return <label className="inline-field">Catcher <CatcherSelect className="input" value={catcher} onChange={setCatcher} emptyLabel="Everyone" /></label>;
}
