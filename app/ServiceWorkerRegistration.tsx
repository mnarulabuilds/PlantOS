"use client";

import { useEffect } from "react";
import { reportError } from "../src/lib/telemetry";

/** Registers the offline service worker in production builds only. */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch((error) => {
      reportError(error, { area: "service-worker" });
    });
  }, []);
  return null;
}
