import { DurableObject } from 'cloudflare:workers';

/*
 * Shared storage for the dashboard. Everyone with the link reads and writes the same data; there are no logins yet.
 * One SQLite-backed Durable Object holds two things:
 *   items  – every record (clip, lesson, note, time, pitch…) as JSON, each stamped with a revision number
 *   files  – uploaded video and audio, split into chunks because a single row can't exceed 2 MB
 */
interface Env { LAB: DurableObjectNamespace<CatcherLab> }

const KINDS = new Set(['catcher', 'clip', 'lesson', 'note', 'time', 'pitch', 'block']);
const ID = /^[A-Za-z0-9-]{8,64}$/;
const CHUNK = 1_500_000;
const MAX_ITEM = 1_000_000;
const MAX_FILE = 500_000_000;
/** Cloudflare's free plan stops at 5 GB; leave room for the records. */
const MAX_TOTAL = 4_700_000_000;
const DAY = 86_400_000;

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const fail = (status: number, error: string) => json({ error }, status);

export default {
  async fetch(req, env): Promise<Response> {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return fail(404, 'Not found.');
    // Other websites must not be able to write here through a visitor's browser.
    const origin = req.headers.get('Origin');
    if (req.method !== 'GET' && req.method !== 'HEAD' && origin && new URL(origin).host !== url.host) return fail(403, 'Wrong site.');
    return env.LAB.get(env.LAB.idFromName('main')).fetch(req);
  },
} satisfies ExportedHandler<Env>;

interface Op { kind: string; id: string; base: number; data: unknown }
type FileRow = { id: string; type: string; size: number; done: number };

export class CatcherLab extends DurableObject<Env> {
  private sql: SqlStorage;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS items (kind TEXT NOT NULL, id TEXT NOT NULL, v INTEGER NOT NULL, data TEXT, PRIMARY KEY (kind, id)) WITHOUT ROWID;
      CREATE INDEX IF NOT EXISTS items_v ON items (v);
      CREATE TABLE IF NOT EXISTS files (id TEXT PRIMARY KEY, type TEXT NOT NULL, size INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS chunks (file TEXT NOT NULL, idx INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY (file, idx));
    `);
  }

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const [, , what, id, idx] = url.pathname.split('/');
    const m = req.method;
    if (what === 'state' && m === 'GET') return this.state(Number(url.searchParams.get('since')) || 0);
    if (what === 'items' && m === 'POST') return this.write(req);
    if (what === 'files') {
      if (!id && m === 'POST') return this.startFile(req);
      if (id && idx && m === 'PUT') return this.putChunk(id, Number(idx), req);
      if (id && !idx && m === 'POST') return this.finishFile(id);
      if (id && !idx && (m === 'GET' || m === 'HEAD')) return this.serveFile(id, req);
    }
    return fail(404, 'Not found.');
  }

  private rev() {
    return this.sql.exec<{ v: number | null }>('SELECT MAX(v) AS v FROM items').one().v ?? 0;
  }

  /** Everything changed after revision `since`. Deleted records come back with data: null. */
  private state(since: number) {
    const rev = this.rev();
    // A browser ahead of the server means storage was reset: send everything again.
    const from = since > rev ? 0 : since;
    const items = from === rev ? [] : this.sql.exec<{ kind: string; id: string; v: number; data: string | null }>('SELECT kind, id, v, data FROM items WHERE v > ?', from)
      .toArray().map((r) => ({ kind: r.kind, id: r.id, v: r.v, data: r.data === null ? null : JSON.parse(r.data) as unknown }));
    return json({ rev, reset: from !== since, items });
  }

  /**
   * Saves a batch. Each op names the revision it was based on; if someone else changed the record since,
   * nothing is written for it and the current copy goes back, so the browser can redo its edit on top.
   */
  private async write(req: Request) {
    const body = await req.json<{ ops?: Op[] }>().catch(() => null);
    const ops = body?.ops;
    if (!Array.isArray(ops) || ops.length > 500) return fail(400, 'Bad request.');
    for (const o of ops) {
      if (!KINDS.has(o?.kind) || typeof o.id !== 'string' || !ID.test(o.id) || !Number.isInteger(o.base)) return fail(400, 'Bad record.');
      if (o.data !== null && (typeof o.data !== 'object' || Array.isArray(o.data))) return fail(400, 'Bad record.');
    }
    const results = this.ctx.storage.transactionSync(() => {
      let rev = this.rev();
      return ops.map((o) => {
        const row = this.sql.exec<{ v: number; data: string | null }>('SELECT v, data FROM items WHERE kind = ? AND id = ?', o.kind, o.id).toArray()[0];
        const v = row?.v ?? 0;
        const before = row?.data ? JSON.parse(row.data) as Record<string, unknown> : null;
        if (v !== o.base) return { ok: false, v, data: before };
        const text = o.data === null ? null : JSON.stringify(o.data);
        if (text && text.length > MAX_ITEM) return { ok: false, v, data: before, error: 'That is too large to save.' };
        rev++;
        this.sql.exec('INSERT INTO items (kind, id, v, data) VALUES (?, ?, ?, ?) ON CONFLICT (kind, id) DO UPDATE SET v = excluded.v, data = excluded.data', o.kind, o.id, rev, text);
        if (o.kind === 'clip' && before) {
          const now = (o.data ?? {}) as Record<string, unknown>;
          for (const k of ['file', 'audioFile']) if (typeof before[k] === 'string' && before[k] !== now[k]) this.dropFile(before[k]);
        }
        return { ok: true, v: rev, data: o.data };
      });
    });
    return json({ results });
  }

  /* ---------- files ---------- */
  private dropFile(id: string) {
    this.sql.exec('DELETE FROM chunks WHERE file = ?', id);
    this.sql.exec('DELETE FROM files WHERE id = ?', id);
  }
  private file(id: string) {
    return this.sql.exec<FileRow>('SELECT id, type, size, done FROM files WHERE id = ?', id).toArray()[0];
  }

  private async startFile(req: Request) {
    const b = await req.json<{ type?: string; size?: number }>().catch(() => null);
    const size = b?.size;
    if (!b || typeof size !== 'number' || !Number.isInteger(size) || size <= 0) return fail(400, 'That file is empty.');
    // Only media types are ever served back, so an uploaded web page can't run on this site.
    const type = (b.type ?? '').toLowerCase();
    if (!/^(video|audio)\/[a-z0-9.+-]+(;[ a-z0-9=.,"+-]*)?$/.test(type)) return fail(415, 'Only video and audio files can be uploaded.');
    if (size > MAX_FILE) return fail(413, 'That file is over 500 MB. Trim it or record at 1080p.');
    for (const f of this.sql.exec<{ id: string }>('SELECT id FROM files WHERE done = 0 AND created < ?', Date.now() - DAY).toArray()) this.dropFile(f.id);
    const used = this.sql.exec<{ n: number | null }>('SELECT SUM(size) AS n FROM files').one().n ?? 0;
    if (used + size > MAX_TOTAL) return fail(507, 'Video storage is full. Delete some old clips first.');
    const id = crypto.randomUUID();
    // Chrome won't reliably play "video/quicktime", but an iPhone .MOV is the same container as .mp4.
    this.sql.exec('INSERT INTO files (id, type, size, created) VALUES (?, ?, ?, ?)', id, type === 'video/quicktime' ? 'video/mp4' : type, size, Date.now());
    return json({ id, chunk: CHUNK });
  }

  private async putChunk(id: string, idx: number, req: Request) {
    const f = this.file(id);
    if (!f || f.done) return fail(404, 'That upload has expired. Start it again.');
    if (!Number.isInteger(idx) || idx < 0 || idx * CHUNK >= f.size) return fail(400, 'Bad chunk.');
    const expected = Math.min(CHUNK, f.size - idx * CHUNK);
    if (Number(req.headers.get('Content-Length') ?? expected) !== expected) return fail(400, 'Bad chunk.');
    const data = await req.arrayBuffer();
    if (data.byteLength !== expected) return fail(400, 'Bad chunk.');
    this.sql.exec('INSERT OR REPLACE INTO chunks (file, idx, data) VALUES (?, ?, ?)', id, idx, data);
    return json({ ok: true });
  }

  private finishFile(id: string) {
    const f = this.file(id);
    if (!f) return fail(404, 'That upload has expired. Start it again.');
    const n = this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM chunks WHERE file = ?', id).one().n;
    if (n !== Math.ceil(f.size / CHUNK)) return fail(409, 'Part of the file is missing. Try again.');
    this.sql.exec('UPDATE files SET done = 1 WHERE id = ?', id);
    return json({ id });
  }

  /** Streams a file. Range requests are what let the player scrub, and Safari won't play video without them. */
  private serveFile(id: string, req: Request) {
    const f = this.file(id);
    if (!f || !f.done) return fail(404, 'That file is gone.');
    let start = 0, end = f.size - 1, status = 200;
    const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('Range') ?? '');
    if (r && (r[1] || r[2])) {
      if (r[1]) { start = Number(r[1]); if (r[2]) end = Math.min(end, Number(r[2])); }
      else start = Math.max(0, f.size - Number(r[2]));
      if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${f.size}` } });
      status = 206;
    }
    const headers = new Headers({
      'Content-Type': f.type, 'Content-Length': String(end - start + 1), 'Accept-Ranges': 'bytes',
      'Cache-Control': 'private, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox",
    });
    if (status === 206) headers.set('Content-Range', `bytes ${start}-${end}/${f.size}`);
    if (req.method === 'HEAD') return new Response(null, { status, headers });

    let pos = start;
    const body = new ReadableStream<Uint8Array>({
      pull: (c) => {
        if (pos > end) { c.close(); return; }
        const idx = Math.floor(pos / CHUNK), from = idx * CHUNK;
        const row = this.sql.exec<{ data: ArrayBuffer }>('SELECT data FROM chunks WHERE file = ? AND idx = ?', id, idx).toArray()[0];
        if (!row) { c.error(new Error('File was deleted.')); return; }
        c.enqueue(new Uint8Array(row.data).slice(pos - from, end - from + 1));
        pos = from + CHUNK;
      },
    }, { highWaterMark: 1 });
    return new Response(body, { status, headers });
  }
}
