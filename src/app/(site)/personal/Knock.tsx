"use client";
import { useRef } from "react";
import { useRouter } from "next/navigation";
import { getApi } from "@/lib/api";

/** Five taps within four seconds opens the dashboard, or sign in, as on the other layouts. */
export function Knock() {
  const router = useRouter();
  const taps = useRef<number[]>([]);
  const knock = () => {
    const now = Date.now();
    taps.current = [...taps.current.filter((t) => now - t < 4000), now];
    if (taps.current.length < 5) return;
    taps.current = [];
    getApi().getSession().then(() => router.push("/dashboard"), () => router.push("/login"));
  };
  return <button type="button" className="ps-knock" aria-label="Ornament" onClick={knock}>❦</button>;
}
