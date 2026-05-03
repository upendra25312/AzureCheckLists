import type { Metadata } from "next";
import { DemoReviewPage } from "./demo-review-page";

export const metadata: Metadata = {
  title: "Demo Review — Azure Review Assistant",
  description:
    "See a complete ARB workflow end-to-end — findings, scorecard, domain scores, and reviewer decision — no sign-in required.",
};

export default function DemoPage() {
  return <DemoReviewPage />;
}
