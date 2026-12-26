import { useEffect, useRef, useState } from 'react';

// Minimal data-loading hook. Include every variable the query depends on in `key`.
export function useQuery<T>(key: string, fn: () => Promise<T>) {
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const [state, setState] = useState<{ data?: T; error?: string; loading: boolean }>({
    loading: true,
  });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true }));
    fnRef
      .current()
      .then((data) => alive && setState({ data, loading: false }))
      .catch(
        (e: unknown) =>
          alive && setState({ error: e instanceof Error ? e.message : String(e), loading: false }),
      );
    return () => {
      alive = false;
    };
  }, [key, tick]);
  return { ...state, reload: () => setTick((n) => n + 1) };
}
