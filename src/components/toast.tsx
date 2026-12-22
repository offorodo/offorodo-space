"use client";
import { useEffect, useState } from "react";

type Toast = { text: string; undo?: () => void | Promise<void> };

export const toast = (text: string, undo?: Toast["undo"]) => window.dispatchEvent(new CustomEvent<Toast>("toast", { detail: { text, undo } }));

export function Toaster() {
  const [current, setCurrent] = useState<Toast | null>(null);
  useEffect(() => {
    const show = (e: Event) => setCurrent((e as CustomEvent<Toast>).detail);
    window.addEventListener("toast", show);
    return () => window.removeEventListener("toast", show);
  }, []);
  useEffect(() => {
    if (!current) return;
    const timer = window.setTimeout(() => setCurrent(null), current.undo ? 8000 : 3000);
    return () => window.clearTimeout(timer);
  }, [current]);
  return <div className="toasts" role="status">
    {current && <div className="toast"><span>{current.text}</span>
      {current.undo && <button type="button" onClick={() => { const undo = current.undo!; setCurrent(null); void undo(); }}>Undo</button>}
    </div>}
  </div>;
}
