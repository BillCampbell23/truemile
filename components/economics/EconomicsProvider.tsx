'use client';

import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import type { TruckEconomics, VerdictThresholds } from '@/lib/economics';

/**
 * The offline guarantee for the Load Check hero: economics/thresholds are
 * fetched ONCE, server-side, by the (app) layout, then handed down through
 * this context. The client never fetches economics itself — it only ever
 * reads props (normal) or this localStorage mirror (last resort), so the
 * verdict still computes with no signal.
 */
const STORAGE_KEY = 'tm.econ.v1';

export interface EconomicsContextValue {
  economics: TruckEconomics;
  thresholds: VerdictThresholds;
  truckId: string;
}

interface CachedEconomics extends EconomicsContextValue {
  cachedAt: string;
}

const EconomicsContext = createContext<EconomicsContextValue | null>(null);

/** True for a plain object with at least one own key — a cheap shape guard before trusting parsed JSON. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Reads the last-known-good economics from localStorage. Returns null on any missing/malformed data. */
function readCache(): EconomicsContextValue | null {
  if (typeof window === 'undefined') return null;

  let raw: string | null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      !isRecord(parsed) ||
      !isRecord(parsed.economics) ||
      !isRecord(parsed.thresholds) ||
      typeof parsed.truckId !== 'string'
    ) {
      return null;
    }
    const cached = parsed as unknown as CachedEconomics;
    return { economics: cached.economics, thresholds: cached.thresholds, truckId: cached.truckId };
  } catch {
    // Corrupt JSON — ignore the cache rather than throw.
    return null;
  }
}

function writeCache(value: EconomicsContextValue): void {
  if (typeof window === 'undefined') return;
  try {
    const cached: CachedEconomics = { ...value, cachedAt: new Date().toISOString() };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cached));
  } catch {
    // Storage full/unavailable (private browsing, quota) — the cache is
    // best-effort; the current session still works from props.
  }
}

interface EconomicsProviderProps extends EconomicsContextValue {
  children: ReactNode;
}

export function EconomicsProvider({ economics, thresholds, truckId, children }: EconomicsProviderProps) {
  const value = useMemo<EconomicsContextValue>(
    () => ({ economics, thresholds, truckId }),
    [economics, thresholds, truckId],
  );

  // On mount + whenever the server-fresh values change: mirror to
  // localStorage so a later fully-offline load (e.g. app relaunched with no
  // signal, before the layout can re-fetch) still has something to render.
  useEffect(() => {
    writeCache(value);
  }, [value]);

  return <EconomicsContext.Provider value={value}>{children}</EconomicsContext.Provider>;
}

/**
 * Freshest available economics: context (the normal path, populated by the
 * (app) layout) or, if this is somehow rendered without a provider above it
 * — not expected in Phase 1 — the localStorage cache from the last time the
 * provider ran. Throws only if neither is available (nothing sane to render).
 */
export function useEconomics(): EconomicsContextValue {
  const ctx = useContext(EconomicsContext);
  if (ctx) return ctx;

  const cached = readCache();
  if (cached) return cached;

  throw new Error(
    'useEconomics: no <EconomicsProvider> in the tree and no cached economics in localStorage. ' +
      'Wrap this screen in <EconomicsProvider> (see app/(app)/layout.tsx).',
  );
}
