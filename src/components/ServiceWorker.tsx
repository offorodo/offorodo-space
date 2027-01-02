"use client";
import { useEffect } from "react";
import { shouldReload } from "@/lib/appUpdate";

export function ServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator) || window.location.protocol !== "https:") return;

    let active = true;
    let registration: ServiceWorkerRegistration | undefined;

    const build = document.querySelector<HTMLMetaElement>('meta[name="build"]')?.content;
    let waiting = "", touched = false, typed = false, checked = 0;

    const checkForUpdate = () => {
      if (active && navigator.onLine && registration) {
        void registration.update().catch(() => {});
        // Ask for this page to be fetched again; the answer comes back if a newer deploy was saved.
        if (build && !waiting && Date.now() - checked > 60_000 && document.visibilityState === "visible") {
          const worker = navigator.serviceWorker.controller;
          if (worker) { checked = Date.now(); worker.postMessage({ type: "check", path: location.pathname, build }); }
        }
      }
    };

    const apply = () => {
      if (!waiting || !shouldReload({ sinceStart: performance.now(), touched, typed, hidden: document.visibilityState === "hidden" })) return;
      try {
        // Once per deploy, so a page that stays old cannot reload forever.
        if (sessionStorage.getItem("updated:build") === waiting) return;
        sessionStorage.setItem("updated:build", waiting);
        sessionStorage.setItem("resume:scroll", String(window.scrollY));
      } catch { return; }
      window.location.reload();
    };
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === "updated") { waiting = event.data.build; apply(); }
    };
    const onTouch = () => { touched = true; };
    const onType = () => { touched = true; typed = true; };
    navigator.serviceWorker.addEventListener("message", onMessage);
    navigator.serviceWorker.startMessages();
    window.addEventListener("pointerdown", onTouch, true);
    window.addEventListener("keydown", onTouch, true);
    window.addEventListener("input", onType, true);
    document.addEventListener("visibilitychange", apply);

    void navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" })
      .then((result) => {
        if (!active) return;
        registration = result;
        // Check Vercel immediately, then whenever the app returns to foreground.
        checkForUpdate();
      })
      .catch(() => {});

    window.addEventListener("focus", checkForUpdate);
    document.addEventListener("visibilitychange", checkForUpdate);
    window.addEventListener("online", checkForUpdate);

    return () => {
      active = false;
      window.removeEventListener("focus", checkForUpdate);
      document.removeEventListener("visibilitychange", checkForUpdate);
      window.removeEventListener("online", checkForUpdate);
      navigator.serviceWorker.removeEventListener("message", onMessage);
      window.removeEventListener("pointerdown", onTouch, true);
      window.removeEventListener("keydown", onTouch, true);
      window.removeEventListener("input", onType, true);
      document.removeEventListener("visibilitychange", apply);
    };
  }, []);

  return null;
}
