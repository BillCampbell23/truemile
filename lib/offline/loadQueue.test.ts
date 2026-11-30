import { describe, expect, test, vi } from 'vitest';
import { drain, enqueue, readQueue, type LoadSavePayload, type StorageLike } from './loadQueue';

/** In-memory fake for localStorage — no jsdom/browser needed. */
function fakeStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (key) => (store.has(key) ? store.get(key)! : null),
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

const PAYLOAD: LoadSavePayload = {
  truckId: 'truck-1',
  rate: 1500,
  loadedMiles: 500,
  deadheadMiles: 60,
  tolls: 0,
  status: 'quoted',
  verdict: 'green',
  netProfit: 200,
  netPerTotalMile: 0.36,
  cpmSnapshot: {
    cpm: { fixedCpm: 0.3, fuelCpm: 0.3, reserveCpm: 0.15, totalCpm: 0.75 },
    thresholds: { greenMinNetPerMile: 0.5, redMaxNetPerMile: 0 },
  },
};

describe('loadQueue', () => {
  test('enqueue adds an item to storage under tm.loadQueue.v1', () => {
    const storage = fakeStorage();
    const item = enqueue(PAYLOAD, storage);

    expect(storage.getItem('tm.loadQueue.v1')).not.toBeNull();
    const queue = readQueue(storage);
    expect(queue).toHaveLength(1);
    expect(queue[0].id).toBe(item.id);
    expect(queue[0].payload).toEqual(PAYLOAD);
    expect(typeof queue[0].queuedAt).toBe('string');
  });

  test('enqueue preserves FIFO order across multiple items', () => {
    const storage = fakeStorage();
    enqueue({ ...PAYLOAD, rate: 1 }, storage);
    enqueue({ ...PAYLOAD, rate: 2 }, storage);
    enqueue({ ...PAYLOAD, rate: 3 }, storage);

    const queue = readQueue(storage);
    expect(queue.map((q) => q.payload.rate)).toEqual([1, 2, 3]);
  });

  test('readQueue returns an empty array when nothing is queued', () => {
    const storage = fakeStorage();
    expect(readQueue(storage)).toEqual([]);
  });

  test('readQueue ignores corrupt JSON rather than throwing', () => {
    const storage = fakeStorage();
    storage.setItem('tm.loadQueue.v1', 'not json{{{');
    expect(readQueue(storage)).toEqual([]);
  });

  test('readQueue ignores a non-array payload', () => {
    const storage = fakeStorage();
    storage.setItem('tm.loadQueue.v1', JSON.stringify({ not: 'an array' }));
    expect(readQueue(storage)).toEqual([]);
  });

  test('drain sends all items in FIFO order and empties the queue on success', async () => {
    const storage = fakeStorage();
    enqueue({ ...PAYLOAD, rate: 1 }, storage);
    enqueue({ ...PAYLOAD, rate: 2 }, storage);

    const sentRates: number[] = [];
    const sender = vi.fn(async (payload: LoadSavePayload) => {
      sentRates.push(payload.rate);
      return { ok: true };
    });

    const result = await drain(sender, storage);

    expect(sentRates).toEqual([1, 2]);
    expect(sender).toHaveBeenCalledTimes(2);
    expect(result.remaining).toBe(0);
    expect(result.sent).toHaveLength(2);
    expect(readQueue(storage)).toEqual([]);
  });

  test('drain against an empty queue never calls the sender', async () => {
    const storage = fakeStorage();
    const sender = vi.fn();

    const result = await drain(sender, storage);

    expect(sender).not.toHaveBeenCalled();
    expect(result.remaining).toBe(0);
    expect(result.sent).toEqual([]);
  });

  test('drain stops on the first failure, leaving it and later items queued', async () => {
    const storage = fakeStorage();
    enqueue({ ...PAYLOAD, rate: 1 }, storage);
    enqueue({ ...PAYLOAD, rate: 2 }, storage);
    enqueue({ ...PAYLOAD, rate: 3 }, storage);

    const sender = vi
      .fn<(payload: LoadSavePayload) => Promise<{ ok: boolean; error?: string }>>()
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValueOnce({ ok: false, error: 'network unreachable' })
      .mockResolvedValueOnce({ ok: true });

    const result = await drain(sender, storage);

    // Stops after the 2nd call — never attempts the 3rd item.
    expect(sender).toHaveBeenCalledTimes(2);
    expect(result.remaining).toBe(2);
    expect(result.sent).toHaveLength(1);

    const remainingQueue = readQueue(storage);
    expect(remainingQueue.map((q) => q.payload.rate)).toEqual([2, 3]);
  });

  test('a thrown sender error is treated as a failure and stops the drain (partial failure)', async () => {
    const storage = fakeStorage();
    enqueue({ ...PAYLOAD, rate: 1 }, storage);
    enqueue({ ...PAYLOAD, rate: 2 }, storage);

    const sender = vi
      .fn<(payload: LoadSavePayload) => Promise<{ ok: boolean; error?: string }>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ ok: true });

    const result = await drain(sender, storage);

    expect(sender).toHaveBeenCalledTimes(1);
    expect(result.remaining).toBe(2);
    expect(readQueue(storage).map((q) => q.payload.rate)).toEqual([1, 2]);
  });

  test('a subsequent successful drain call resumes and clears the rest of the queue', async () => {
    const storage = fakeStorage();
    enqueue({ ...PAYLOAD, rate: 1 }, storage);
    enqueue({ ...PAYLOAD, rate: 2 }, storage);

    const failing = vi.fn(async () => ({ ok: false, error: 'down' }));
    await drain(failing, storage);
    expect(readQueue(storage)).toHaveLength(2);

    const succeeding = vi.fn(async () => ({ ok: true }));
    const result = await drain(succeeding, storage);

    expect(succeeding).toHaveBeenCalledTimes(2);
    expect(result.remaining).toBe(0);
    expect(readQueue(storage)).toEqual([]);
  });

  test('a second concurrent drain call is a no-op — items are sent exactly once', async () => {
    const storage = fakeStorage();
    enqueue({ ...PAYLOAD, rate: 1 }, storage);
    enqueue({ ...PAYLOAD, rate: 2 }, storage);

    let releaseFirstSend: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      releaseFirstSend = resolve;
    });
    const sentRates: number[] = [];
    const sender = vi.fn(async (payload: LoadSavePayload) => {
      sentRates.push(payload.rate);
      await gate;
      return { ok: true };
    });

    // Start the first drain — it reads the queue and blocks mid-send on item 1.
    const firstDrain = drain(sender, storage);
    await Promise.resolve();
    await Promise.resolve();

    // A second, overlapping drain call (e.g. 'online' and 'visibilitychange'
    // firing together) must no-op instead of re-reading and re-sending.
    const secondResult = await drain(sender, storage);
    expect(secondResult.sent).toEqual([]);
    expect(sender).toHaveBeenCalledTimes(1);

    releaseFirstSend();
    const firstResult = await firstDrain;

    expect(sentRates).toEqual([1, 2]);
    expect(sender).toHaveBeenCalledTimes(2);
    expect(firstResult.sent).toHaveLength(2);
    expect(firstResult.remaining).toBe(0);
    expect(readQueue(storage)).toEqual([]);
  });

  test('an item enqueued mid-drain survives the drain write-back', async () => {
    const storage = fakeStorage();
    const item1 = enqueue({ ...PAYLOAD, rate: 1 }, storage);

    let releaseSend: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      releaseSend = resolve;
    });
    const sender = vi.fn(async () => {
      await gate;
      return { ok: true };
    });

    // Start draining item 1 — it blocks before completing the send.
    const drainPromise = drain(sender, storage);
    await Promise.resolve();
    await Promise.resolve();

    // Simulate a new save queued while the drain is still in flight.
    const item2 = enqueue({ ...PAYLOAD, rate: 2 }, storage);

    releaseSend();
    const result = await drainPromise;

    expect(result.sent).toEqual([item1.id]);
    const remainingQueue = readQueue(storage);
    expect(remainingQueue.map((q) => q.id)).toEqual([item2.id]);
    expect(remainingQueue.map((q) => q.payload.rate)).toEqual([2]);
  });
});
