import type { CpmBreakdown, LoadStatus, Verdict, VerdictThresholds } from '@/lib/economics';

/**
 * The Load Check screen must work with no signal. A save that can't reach
 * the server is queued here instead of failing loudly, then drained the
 * moment connectivity comes back (see components/offline/QueueFlusher.tsx).
 * No React/DOM/Next imports — pure and storage-agnostic so it's unit
 * testable with a fake storage, no jsdom required.
 */

const QUEUE_KEY = 'tm.loadQueue.v1';

/** Statuses saveable from the Load Check screen — 'completed' is a Loads-list-only transition. */
export type SaveLoadStatus = Extract<LoadStatus, 'passed' | 'quoted' | 'accepted'>;

/** Everything the saveLoad server action needs, plus the verdict snapshot taken at decision time. */
export interface LoadSavePayload {
  truckId: string;
  rate: number;
  loadedMiles: number;
  deadheadMiles: number;
  tolls: number;
  status: SaveLoadStatus;
  verdict: Verdict;
  netProfit: number;
  netPerTotalMile: number;
  cpmSnapshot: { cpm: CpmBreakdown; thresholds: VerdictThresholds };
}

/** A queued save, tagged with a locally-generated id and the time it was queued. */
export interface QueuedLoad {
  id: string;
  payload: LoadSavePayload;
  queuedAt: string;
}

/** Minimal storage contract — matches window.localStorage, satisfiable by a fake in tests. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

/** Result of attempting to send one queued item. */
export interface SendResult {
  ok: boolean;
  error?: string;
}

export type LoadSender = (payload: LoadSavePayload) => Promise<SendResult>;

export interface DrainResult {
  /** ids that were successfully sent and removed from the queue this call. */
  sent: string[];
  /** items still queued after this call (0 means the queue is now empty). */
  remaining: number;
}

function getDefaultStorage(): StorageLike {
  if (typeof window === 'undefined' || !window.localStorage) {
    throw new Error('loadQueue: no storage available outside the browser — pass a StorageLike explicitly');
  }
  return window.localStorage;
}

function generateId(): string {
  return `q_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

/** Reads the queue, tolerating a missing key, corrupt JSON, or a non-array payload by returning []. */
export function readQueue(storage: StorageLike = getDefaultStorage()): QueuedLoad[] {
  const raw = storage.getItem(QUEUE_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QueuedLoad[]) : [];
  } catch {
    return [];
  }
}

function writeQueue(storage: StorageLike, queue: QueuedLoad[]): void {
  storage.setItem(QUEUE_KEY, JSON.stringify(queue));
}

/** Append a failed save to the end of the queue (FIFO — oldest saves sync first). */
export function enqueue(payload: LoadSavePayload, storage: StorageLike = getDefaultStorage()): QueuedLoad {
  const queue = readQueue(storage);
  const item: QueuedLoad = { id: generateId(), payload, queuedAt: new Date().toISOString() };
  writeQueue(storage, [...queue, item]);
  return item;
}

/**
 * Guards against overlapping drains. QueueFlusher calls `drain` from three
 * ungated triggers (mount, 'online', visibilitychange) that can fire close
 * together; without this, two drains would each read the same queue and
 * double-send items. A concurrent call while one is already running is a
 * no-op — the in-flight drain will pick up anything still queued.
 */
let draining = false;

/**
 * Drain the queue FIFO: call `sender` for each item in order, removing it on
 * success. Stops at the first failure (thrown or `{ok:false}`) and leaves
 * that item plus everything after it queued — never reorders, never skips,
 * so a persistently-broken item can't block-and-lose the ones behind it,
 * and a later call resumes right where this one stopped.
 */
export async function drain(sender: LoadSender, storage: StorageLike = getDefaultStorage()): Promise<DrainResult> {
  if (draining) {
    return { sent: [], remaining: readQueue(storage).length };
  }
  draining = true;
  try {
    const queue = readQueue(storage);
    const sent: string[] = [];

    for (const item of queue) {
      let result: SendResult;
      try {
        result = await sender(item.payload);
      } catch (err) {
        result = { ok: false, error: err instanceof Error ? err.message : String(err) };
      }

      if (!result.ok) break;
      sent.push(item.id);
    }

    // Re-read the CURRENT queue at write-back time instead of writing back
    // the up-front snapshot — an item enqueued while this drain was in
    // flight is appended directly to storage and must survive the write.
    // Remove only the ids that were actually sent; this naturally preserves
    // a failed item and everything after it (they were never added to
    // `sent`), same as the old queue.slice(i) behavior, plus new arrivals.
    const sentIds = new Set(sent);
    const remainingQueue = readQueue(storage).filter((q) => !sentIds.has(q.id));
    writeQueue(storage, remainingQueue);
    return { sent, remaining: remainingQueue.length };
  } finally {
    draining = false;
  }
}
