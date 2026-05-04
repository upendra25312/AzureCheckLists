"use client";

import { ApplicationInsights } from "@microsoft/applicationinsights-web";

const connectionString = process.env.NEXT_PUBLIC_APPINSIGHTS_CONNECTION_STRING;

let appInsights: ApplicationInsights | null = null;

function getAppInsights(): ApplicationInsights | null {
  if (typeof window === "undefined") return null;
  if (!connectionString) return null;

  if (!appInsights) {
    appInsights = new ApplicationInsights({
      config: {
        connectionString,
        enableAutoRouteTracking: true,
        enableRequestHeaderTracking: true,
        enableResponseHeaderTracking: false,
        disableFetchTracking: false,
        maxBatchSizeInBytes: 10000,
        maxBatchInterval: 15000,
      },
    });
    appInsights.loadAppInsights();
    appInsights.trackPageView();
  }

  return appInsights;
}

export type ArbEvent =
  | { name: "arb_review_started"; properties?: Record<string, string> }
  | { name: "arb_review_completed"; properties?: { score?: string; findings?: string } }
  | { name: "arb_export_triggered"; properties: { format: "csv" | "html" | "md" } }
  | { name: "arb_finding_overridden"; properties?: { domain?: string; severity?: string } }
  | { name: "arb_signin_initiated"; properties?: { from?: string } };

export function trackArbEvent(event: ArbEvent): void {
  const ai = getAppInsights();
  if (!ai) return;
  ai.trackEvent({ name: event.name }, event.properties);
}

export function initTelemetry(): void {
  getAppInsights();
}
