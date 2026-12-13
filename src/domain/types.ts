export type Area = 'Receiving' | 'Blocking' | 'Throwing' | 'Game Calling';
export const AREAS: Area[] = ['Receiving', 'Blocking', 'Throwing', 'Game Calling'];

export type NoteKind = 'good' | 'fix' | 'note' | 'voice';
export interface Note { t: number; k: NoteKind; text: string }

export type Tool = 'pen' | 'arrow' | 'circle' | 'angle';
/** A drawing pinned to a moment in the clip. Points are 0–1, relative to the video frame. */
export interface Shape { t: number; tool: Tool; color: string; pts: [number, number][] }

export interface Timing { catch?: number; release?: number; arrive?: number }

/** A catcher in the list. Other records point here by id, so a rename shows up everywhere. */
export interface Catcher { id: string; name: string; createdAt: number }

export interface Clip {
  id: string;
  title: string;
  /** Catcher id, or '' when nobody was picked. Same for every `catcher` field below. */
  catcher: string;
  area: Area;
  by: 'Catcher' | 'Coach';
  createdAt: number;
  /** Uploaded file ids; play them with fileUrl(). */
  file: string;
  audioFile?: string;
  duration: number;
  notes: Note[];
  drawings: Shape[];
  timing: Timing;
  scores: Record<number, number>;
  /** Set when this clip is a recorded coach review of another clip. */
  reviewOf?: string;
}

export interface Pitch { id: string; catcher: string; at: number; x: number; y: number; call: 'S' | 'B'; src: 'coach' | 'trackman' }

export type BlockOutcome = 'sm' | 'rb' | 'pb';
export interface BlockRep { id: string; catcher: string; at: number; c: number; r: number; out: BlockOutcome }

export const NOTE_LABEL: Record<NoteKind, string> = { good: 'Doing well', fix: 'Fix', note: 'Note', voice: 'Voice' };

/* ---------- Times ---------- */
export type TimeKind = 'Pop time to 2B' | 'Pop time to 3B' | 'Exchange' | 'Other';
export const TIME_KINDS: TimeKind[] = ['Pop time to 2B', 'Pop time to 3B', 'Exchange', 'Other'];
/** A time someone typed in, e.g. from a stopwatch. Times measured on video live on the clip. */
export interface TimeEntry {
  id: string;
  catcher: string;
  kind: TimeKind;
  seconds: number;
  /** YYYY-MM-DD, local. */
  date: string;
  note: string;
  createdAt: number;
}

/* ---------- Session notes ---------- */
export type SessionType = 'Game' | 'Live AB' | 'Bullpen';
export const SESSION_TYPES: SessionType[] = ['Game', 'Live AB', 'Bullpen'];
/** What the catcher or coach thought, written after a game, live AB or bullpen. */
export interface SessionNote {
  id: string;
  type: SessionType;
  by: 'Catcher' | 'Coach';
  catcher: string;
  /** YYYY-MM-DD, local. */
  date: string;
  /** Opponent, pitcher, etc. */
  context: string;
  thoughts: string;
  wentWell: string;
  workOn: string;
  createdAt: number;
}

/* ---------- Lessons ---------- */
/** One block of a lesson plan. `to` links the block to the tool used for it. */
export interface PlanItem { min: number; area: Area; drill: string; detail: string; to?: string; done?: boolean }
export interface Homework { text: string; done: boolean }
export interface Recap {
  summary: string;
  wins: string[];
  workOns: string[];
  clipIds: string[];
  homework: Homework[];
}
export interface Lesson {
  id: string;
  catcher: string;
  coach: string;
  /** Local start time. */
  start: Date;
  minutes: number;
  location: string;
  focus: Area;
  goal: string;
  plan: PlanItem[];
  /** Filled in by the coach after the lesson. */
  recap?: Recap;
  createdAt: number;
}
