'use client';

import { useCallback, useState } from 'react';

/**
 * Thin wrapper over the browser Geolocation API for Load Check's GPS
 * controls. Deliberately imperative (`request()`), never automatic: asking
 * for a driver's location on page load would burn a permission prompt they
 * didn't ask for and may never grant again.
 *
 * Geolocation requires a secure context — truemileapp.com and localhost
 * both qualify; a plain-http origin reports 'unavailable'.
 *
 * Never throws. Every failure lands in `status` so the form can say
 * something honest instead of silently doing nothing.
 */

export type PositionStatus = 'idle' | 'locating' | 'ready' | 'denied' | 'unavailable';

export interface Coords {
  lat: number;
  lng: number;
}

export interface UseCurrentPosition {
  coords: Coords | null;
  status: PositionStatus;
  /** Resolves with the coords, or null on any failure. */
  request: () => Promise<Coords | null>;
  reset: () => void;
}

const GEO_OPTIONS: PositionOptions = {
  // A truck stop fix within a few hundred metres is plenty for city-level
  // deadhead; high accuracy costs battery and time for no useful precision.
  enableHighAccuracy: false,
  timeout: 10000,
  maximumAge: 60000,
};

export function useCurrentPosition(): UseCurrentPosition {
  const [coords, setCoords] = useState<Coords | null>(null);
  const [status, setStatus] = useState<PositionStatus>('idle');

  const reset = useCallback(() => {
    setCoords(null);
    setStatus('idle');
  }, []);

  const request = useCallback(async (): Promise<Coords | null> => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setStatus('unavailable');
      return null;
    }

    setStatus('locating');

    return new Promise<Coords | null>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const next: Coords = { lat: position.coords.latitude, lng: position.coords.longitude };
          setCoords(next);
          setStatus('ready');
          resolve(next);
        },
        (error) => {
          setCoords(null);
          setStatus(error.code === error.PERMISSION_DENIED ? 'denied' : 'unavailable');
          resolve(null);
        },
        GEO_OPTIONS,
      );
    });
  }, []);

  return { coords, status, request, reset };
}
