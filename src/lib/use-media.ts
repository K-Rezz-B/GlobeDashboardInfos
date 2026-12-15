"use client";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

export function useMedia(query: string): boolean {
  const subscribe = useCallback((cb: () => void) => {
    const m = window.matchMedia(query);
    m.addEventListener("change", cb);
    return () => m.removeEventListener("change", cb);
  }, [query]);
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}

export const useReducedMotion = () => useMedia("(prefers-reduced-motion: reduce)");
export const usePhone = () => useMedia("(max-width: 899px)");

/** Heure courante, à la minute. Premier rendu = `start`, pour que serveur et navigateur écrivent le même texte. */
export function useNow(start: number): number {
  const [now, setNow] = useState(start);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const timer = setInterval(tick, 60_000);
    return () => clearInterval(timer);
  }, []);
  return Math.max(now, start);
}
