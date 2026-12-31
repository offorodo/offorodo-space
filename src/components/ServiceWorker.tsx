"use client";
import { useEffect } from "react";

export function ServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator) || window.location.protocol !== "https:") return;

    let active = true;
    let registration: ServiceWorkerRegistration | undefined;

    const checkForUpdate = () => {
      if (active && navigator.onLine && registration) {
        void registration.update().catch(() => {});
      }
    };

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
    };
  }, []);

  return null;
}
