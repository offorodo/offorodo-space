import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { readCache, writeCache } from "@/lib/cache";

// Restores before the first paint, so a saved page never flashes empty.
const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** useState that starts from the value saved last time. Call it before the effect that fetches. */
export function useStored<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(initial);
  const first = useRef(value);
  useBeforePaint(() => {
    const saved = readCache<T>(key);
    if (saved !== undefined) setValue(saved);
  }, [key]);
  useEffect(() => {
    if (value !== first.current && value !== null && value !== undefined) writeCache(key, value);
  }, [key, value]);
  return [value, setValue] as const;
}
