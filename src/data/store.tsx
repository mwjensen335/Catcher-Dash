import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { BlockRep, Catcher, Clip, Lesson, Pitch, SessionNote, TimeEntry } from '../domain/types';
import { newId } from '../lib/format';
import { sync, uploadFile, type Data, type Kind } from './sync';

/* App state, typed. Everything here is shared with everyone who has the link (see sync.ts), except which catcher you're looking at. */
type Lists = { catcher: Catcher; clip: Clip; lesson: Lesson; note: SessionNote; time: TimeEntry; pitch: Pitch; block: BlockRep };

/** A clip on its way up. Kept here, not on the page, so it carries on while you use other pages. */
export interface Upload { id: string; title: string; progress: number; error: string; blob: Blob; clip: Omit<Clip, 'file'> }

interface Store {
  loaded: boolean;
  online: boolean;
  unsaved: number;
  error: string;
  catchers: Catcher[];
  clips: Clip[];
  lessons: Lesson[];
  sessionNotes: SessionNote[];
  times: TimeEntry[];
  pitches: Pitch[];
  blockReps: BlockRep[];
  /** The catcher picked at the top of a page; '' means everyone. Remembered on this device. */
  catcher: string;
  setCatcher(id: string): void;
  nameOf(catcherId: string): string;
  add<K extends Kind>(kind: K, ...items: Lists[K][]): void;
  update<K extends Kind>(kind: K, id: string, fn: (x: Lists[K]) => Lists[K]): void;
  remove(kind: Kind, ...ids: string[]): void;
  uploads: Upload[];
  uploadClip(blob: Blob, clip: Omit<Clip, 'file'>): void;
  retryUpload(id: string): void;
  dropUpload(id: string): void;
}

const Ctx = createContext<Store | null>(null);
const CATCHER_KEY = 'battery-lab.catcher';
const readCatcher = () => { try { return localStorage.getItem(CATCHER_KEY) ?? ''; } catch { return ''; } };

// Lesson.start is a Date in the app and an ISO string in storage.
const toStored = (kind: Kind, x: unknown): Data => (kind === 'lesson' ? { ...(x as Lesson), start: (x as Lesson).start.toISOString() } : x as Data);
const fromStored = (kind: Kind, d: Data): unknown => (kind === 'lesson' ? { ...d, start: new Date(d.start as string) } : d);

const add: Store['add'] = (kind, ...items) => sync.change(items.map((x) => ({ kind, id: x.id, fn: () => toStored(kind, x) })));
const update: Store['update'] = (kind, id, fn) => sync.change([{ kind, id, fn: (d) => d && toStored(kind, fn(fromStored(kind, d) as never)) }]);
const remove: Store['remove'] = (kind, ...ids) => sync.change(ids.map((id) => ({ kind, id, fn: () => null })));

export function StoreProvider({ children }: { children: ReactNode }) {
  const snap = useSyncExternalStore(sync.subscribe, sync.getSnapshot);
  const [picked, setPicked] = useState(readCatcher);
  const [uploads, setUploads] = useState<Upload[]>([]);

  const setCatcher = useCallback((id: string) => {
    setPicked(id);
    try { localStorage.setItem(CATCHER_KEY, id); } catch { /* private mode: just not remembered */ }
  }, []);

  const patch = useCallback((id: string, p: Partial<Upload>) => setUploads((us) => us.map((u) => (u.id === id ? { ...u, ...p } : u))), []);
  const send = useCallback(async (id: string, blob: Blob, clip: Omit<Clip, 'file'>) => {
    try {
      const file = await uploadFile(blob, 'video/mp4', (progress) => patch(id, { progress }));
      add('clip', { ...clip, file });
      setUploads((us) => us.filter((u) => u.id !== id));
    } catch (e) { patch(id, { error: e instanceof Error ? e.message : 'The upload failed.' }); }
  }, [patch]);
  const uploadClip: Store['uploadClip'] = useCallback((blob, clip) => {
    const id = newId();
    setUploads((us) => [{ id, title: clip.title, progress: 0, error: '', blob, clip }, ...us]);
    void send(id, blob, clip);
  }, [send]);
  const retryUpload = (id: string) => {
    const u = uploads.find((x) => x.id === id); if (!u) return;
    patch(id, { progress: 0, error: '' });
    void send(id, u.blob, u.clip);
  };
  const dropUpload = (id: string) => setUploads((us) => us.filter((u) => u.id !== id));

  const uploading = uploads.length > 0;
  useEffect(() => {
    if (!uploading) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [uploading]);

  const lists = useMemo(() => {
    const r = snap.records as unknown as Record<Kind, never[]>;
    const catchers = [...r.catcher as Catcher[]].sort((a, b) => a.name.localeCompare(b.name));
    const names = new Map(catchers.map((c) => [c.id, c.name]));
    return {
      catchers,
      nameOf: (id: string) => names.get(id) ?? 'No catcher set',
      clips: [...r.clip as Clip[]].sort((a, b) => b.createdAt - a.createdAt),
      lessons: (r.lesson as Data[]).map((d) => fromStored('lesson', d) as Lesson).sort((a, b) => a.start.getTime() - b.start.getTime()),
      sessionNotes: r.note as SessionNote[],
      times: [...r.time as TimeEntry[]].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt),
      pitches: [...r.pitch as Pitch[]].sort((a, b) => a.at - b.at),
      blockReps: [...r.block as BlockRep[]].sort((a, b) => a.at - b.at),
    };
  }, [snap.records]);
  // A remembered catcher may have been removed by someone else.
  const catcher = lists.catchers.some((c) => c.id === picked) ? picked : '';

  const value: Store = {
    ...lists, loaded: snap.loaded, online: snap.online, unsaved: snap.unsaved, error: snap.error,
    catcher, setCatcher, add, update, remove, uploads, uploadClip, retryUpload, dropUpload,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const v = useContext(Ctx);
  if (!v) throw new Error('useStore must be used inside StoreProvider');
  return v;
}
