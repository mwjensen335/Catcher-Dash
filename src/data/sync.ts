/*
 * Keeps this browser and the shared storage (worker/index.ts) in step.
 * Edits are functions applied to the latest copy of a record. They show up at once, are sent in order,
 * and if someone else changed the same record first, the edit is redone on top of their version.
 */
export type Kind = 'catcher' | 'clip' | 'lesson' | 'note' | 'time' | 'pitch' | 'block';
export type Data = Record<string, unknown>;
/** Gets null if the record doesn't exist; returns null to delete it. */
export type Change = (d: Data | null) => Data | null;
interface Row { kind: Kind; id: string; v: number; data: Data | null }
interface Op { kind: Kind; id: string; fn: Change }

export interface Snapshot {
  loaded: boolean;
  /** False while the server can't be reached. */
  online: boolean;
  unsaved: number;
  error: string;
  records: Record<Kind, Data[]>;
}

const POLL_MS = 6000, RETRY_MS = 3000, BATCH = 400;
const keyOf = (o: { kind: string; id: string }) => `${o.kind}/${o.id}`;
const emptyRecords = (): Snapshot['records'] => ({ catcher: [], clip: [], lesson: [], note: [], time: [], pitch: [], block: [] });

class Sync {
  private server = new Map<string, Row>();
  private pending: Op[] = [];
  private rev = 0;
  private sending = false;
  private polling = false;
  private snap: Snapshot = { loaded: false, online: true, unsaved: 0, error: '', records: emptyRecords() };
  private listeners = new Set<() => void>();
  private timer = 0;

  getSnapshot = () => this.snap;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    if (this.listeners.size === 1) this.start();
    return () => { this.listeners.delete(fn); if (!this.listeners.size) this.stop(); };
  };

  change(ops: Op[]) {
    this.pending.push(...ops);
    this.publish({ error: '' });
    void this.flush();
  }

  private onWake = () => { if (!document.hidden) void this.poll(); };
  private onLeave = (e: BeforeUnloadEvent) => { if (this.pending.length) e.preventDefault(); };
  private start() {
    void this.poll();
    this.timer = window.setInterval(this.onWake, POLL_MS);
    document.addEventListener('visibilitychange', this.onWake);
    window.addEventListener('beforeunload', this.onLeave);
  }
  private stop() {
    clearInterval(this.timer);
    document.removeEventListener('visibilitychange', this.onWake);
    window.removeEventListener('beforeunload', this.onLeave);
  }

  private async poll() {
    if (this.polling) return;
    this.polling = true;
    try {
      const r = await fetch(`/api/state?since=${this.rev}`);
      if (!r.ok) throw new Error(String(r.status));
      const s = await r.json() as { rev: number; reset: boolean; items: Row[] };
      if (s.reset) this.server.clear();
      for (const row of s.items) this.accept(row);
      this.rev = s.rev;
      if (s.items.length || s.reset || !this.snap.loaded || !this.snap.online) this.publish({ loaded: true, online: true });
    } catch {
      if (this.snap.online) this.publish({ online: false });
    } finally { this.polling = false; }
  }

  private accept(row: Row) {
    const have = this.server.get(keyOf(row));
    if (!have || row.v > have.v) this.server.set(keyOf(row), row);
  }

  private async flush() {
    if (this.sending) return;
    this.sending = true;
    while (this.pending.length) {
      // Several edits to one record go out as a single write.
      const batch = this.pending.slice(0, BATCH);
      const out = new Map<string, { kind: Kind; id: string; base: number; data: Data | null }>();
      for (const op of batch) {
        const k = keyOf(op), cur = this.server.get(k);
        const o = out.get(k) ?? { kind: op.kind, id: op.id, base: cur?.v ?? 0, data: cur?.data ?? null };
        o.data = op.fn(o.data);
        out.set(k, o);
      }
      const ops = [...out.values()];
      try {
        const r = await fetch('/api/items', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ops }) });
        if (r.status >= 400 && r.status < 500 && r.status !== 429) {
          const drop = new Set(batch);
          this.pending = this.pending.filter((o) => !drop.has(o));
          this.publish({ error: "That change couldn't be saved." });
          continue;
        }
        if (!r.ok) throw new Error(String(r.status));
        const { results } = await r.json() as { results: { ok: boolean; v: number; data: Data | null; error?: string }[] };
        const done = new Set<string>();
        let error = this.snap.error;
        results.forEach((res, i) => {
          const { kind, id } = ops[i];
          this.accept({ kind, id, v: res.v, data: res.data });
          if (res.ok || res.error) done.add(keyOf(ops[i]));
          if (res.error) error = res.error;
        });
        const sent = new Set(batch.filter((o) => done.has(keyOf(o))));
        this.pending = this.pending.filter((o) => !sent.has(o));
        this.publish({ online: true, error });
      } catch {
        this.publish({ online: false });
        await new Promise((f) => setTimeout(f, RETRY_MS));
      }
    }
    this.sending = false;
  }

  private publish(p: Partial<Omit<Snapshot, 'records' | 'unsaved'>>) {
    const view = new Map<string, { kind: Kind; data: Data | null }>(this.server);
    for (const op of this.pending) view.set(keyOf(op), { kind: op.kind, data: op.fn(view.get(keyOf(op))?.data ?? null) });
    const records = emptyRecords();
    for (const r of view.values()) if (r.data) records[r.kind]?.push(r.data);
    this.snap = { ...this.snap, ...p, records, unsaved: this.pending.length };
    this.listeners.forEach((f) => f());
  }
}

export const sync = new Sync();

/* ---------- files ---------- */
export const fileUrl = (id: string) => `/api/files/${id}`;

async function call(url: string, init: RequestInit, tries = 4): Promise<Response> {
  for (let i = 1; ; i++) {
    let r: Response | null = null;
    try { r = await fetch(url, init); } catch { /* offline; retry below */ }
    if (r?.ok) return r;
    if (r && r.status < 500 || r?.status === 507 || i >= tries) {
      const msg = await r?.json().then((b: { error?: string }) => b.error, () => '');
      throw new Error(msg || 'The upload was interrupted. Check your connection and try again.');
    }
    await new Promise((f) => setTimeout(f, 800 * i));
  }
}

/** Sends a file in pieces, a few at a time, and returns its id. */
export async function uploadFile(f: Blob, fallbackType: string, onProgress: (done: number) => void): Promise<string> {
  const { id, chunk } = await call('/api/files', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: f.type || fallbackType, size: f.size }),
  }).then((r) => r.json()) as { id: string; chunk: number };
  const n = Math.ceil(f.size / chunk);
  let next = 0, sent = 0;
  const worker = async () => {
    while (next < n) {
      const i = next++;
      await call(`/api/files/${id}/${i}`, { method: 'PUT', body: f.slice(i * chunk, (i + 1) * chunk) });
      onProgress(++sent / n);
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  await call(`/api/files/${id}`, { method: 'POST' });
  return id;
}
