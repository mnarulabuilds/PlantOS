"use client";

import { useReportWebVitals } from "next/web-vitals";
import { reportWebVital } from "../src/lib/telemetry";

export function WebVitals() {
  useReportWebVitals((metric) => {
    reportWebVital({ name: metric.name, value: metric.value, rating: metric.rating, id: metric.id });
  });
  return null;
}
