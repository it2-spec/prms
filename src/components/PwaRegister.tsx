"use client";

import { useEffect } from "react";

export default function PwaRegister() {
  useEffect(() => {
    if (
      process.env.NODE_ENV !== "production" &&
      typeof window !== "undefined" &&
      typeof window.performance?.measure === "function"
    ) {
      const perf = window.performance as Performance & { __prmsMeasurePatched?: boolean };
      if (!perf.__prmsMeasurePatched) {
        const origMeasure = perf.measure.bind(perf);
        perf.measure = ((name: string, startOrOptions?: string | PerformanceMeasureOptions, endMark?: string) => {
          try {
            return origMeasure(name, startOrOptions as any, endMark);
          } catch (e) {
            if (e instanceof TypeError && e.message?.includes("negative")) {
              return undefined as unknown as PerformanceMeasure;
            }
            throw e;
          }
        }) as typeof perf.measure;
        perf.__prmsMeasurePatched = true;
      }
    }

    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

    const registerSw = () => {
      navigator.serviceWorker
        .register("/sw.js")
        .then((reg) => {
          console.log("PRMS PWA ServiceWorker active on scope:", reg.scope);
        })
        .catch((err) => {
          console.warn("PRMS PWA ServiceWorker registration failed:", err);
        });
    };

    if (document.readyState === "complete") {
      registerSw();
      return;
    }

    window.addEventListener("load", registerSw);
    return () => {
      window.removeEventListener("load", registerSw);
    };
  }, []);

  return null;
}
