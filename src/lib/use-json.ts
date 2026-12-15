"use client";
import { useCallback, useEffect, useRef, useState } from "react";

interface Options<T> { initial?: T | null; /** Date de `initial` : une page gardée en cache depuis longtemps est relue dès l'ouverture. */ initialAt?: number; enabled?: boolean; /** Relecture périodique, onglet visible seulement. */ every?: number }

/** Lit une route JSON. En cas d'échec, la dernière réponse reste affichée et `error` passe à vrai. */
export function useJson<T>(url: string, { initial = null, initialAt, enabled = true, every }: Options<T> = {}) {
  const [data, setData] = useState<T | null>(initial);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);
  const last = useRef(0);
  const busy = useRef<Promise<T | null> | null>(null);

  const reload = useCallback((): Promise<T | null> => {
    if (busy.current) return busy.current;
    setLoading(true);
    const run = (async () => {
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const next = (await res.json()) as T;
        setData(next);
        setError(false);
        return next;
      } catch {
        setError(true);
        return null;
      } finally {
        last.current = Date.now();
        busy.current = null;
        setLoading(false);
      }
    })();
    busy.current = run;
    return run;
  }, [url]);

  useEffect(() => {
    if (!enabled) return;
    if (!last.current) {
      if (initial) last.current = initialAt ?? Date.now();
      if (!initial || (every && Date.now() - last.current >= every * 2)) void reload();
    }
    if (!every) return;
    const check = () => {
      if (document.visibilityState === "visible" && Date.now() - last.current >= every) void reload();
    };
    const timer = setInterval(check, Math.min(every, 30_000));
    const online = () => void reload();
    document.addEventListener("visibilitychange", check);
    window.addEventListener("online", online);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("online", online);
    };
    // `initial` ne sert qu'au premier rendu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, every, reload]);

  return { data, error, loading, reload };
}
