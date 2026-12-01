import { useEffect, useState } from 'preact/hooks';

const PREFIX = 'prime.';
const listeners = new Map<string, Set<() => void>>();

export function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function write<T>(key: string, value: T) {
  localStorage.setItem(PREFIX + key, JSON.stringify(value));
  listeners.get(key)?.forEach((fn) => fn());
}

/** localStorage-backed state that stays in sync across components. */
export function useStored<T>(key: string, fallback: T): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(() => read(key, fallback));
  useEffect(() => {
    const fn = () => setValue(read(key, fallback));
    if (!listeners.has(key)) listeners.set(key, new Set());
    listeners.get(key)!.add(fn);
    return () => listeners.get(key)!.delete(fn);
  }, [key]);
  return [value, (v: T) => write(key, v)];
}
