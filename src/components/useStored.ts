import { useEffect, useRef, useState } from "react";
import { readCache, writeCache } from "@/lib/cache";

/** useState that starts from the value saved last time. Call it before the effect that fetches. */
export function useStored<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(initial);
  const first = useRef(value);
  useEffect(() => {
    const saved = readCache<T>(key);
    if (saved !== undefined) setValue(saved);
  }, [key]);
  useEffect(() => {
    if (value !== first.current && value !== null && value !== undefined) writeCache(key, value);
  }, [key, value]);
  return [value, setValue] as const;
}
