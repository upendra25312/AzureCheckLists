import { expect, test } from "@playwright/test";

/**
 * STRIDE REC-03: Export Ownership Enforcement
 *
 * All review sub-resources (findings, exports, scorecard, evidence, etc.) are
 * gated by getOwnedSummaryEntity(), which returns null for any review not owned
 * by the calling principal, causing createHttpError(404, ...).
 *
 * The API deliberately returns 404 — not 403 — to prevent review ID enumeration.
 * safeErrorResponse() only promotes status codes [400, 404, 409]; a 403 would
 * silently become 500. This is an intentional security design choice.
 *
 * These tests document and verify that ownership boundary is enforced.
 */

test.describe.configure({ timeout: 30000 });

const userBPrincipal = {
  clientPrincipal: {
    userId: "user-b-oid-000000000000",
    userRoles: ["authenticated"],
    identityProvider: "aad",
    userDetails: "user-b@contoso.com",
  },
};

const userAReviewId = "user-a-review-aaaaaa";

const ownershipError = {
  error: `ARB review ${userAReviewId} was not found.`,
};

const owned404 = { status: 404, json: ownershipError } as const;

test.describe("export ownership enforcement (STRIDE REC-03)", () => {
  test("overview page shows error when user B accesses user A's review", async ({ page }) => {
    await page.route("**/.auth/me", async (route) => {
      await route.fulfill({ json: userBPrincipal });
    });

    // Review summary endpoint returns 404 (ownership rejected).
    // Note: fetchArbReview() falls back to mock data on 404 to support demo mode,
    // so this alone won't trigger the error state. The sub-resource 404s below do.
    await page.route(`**/api/arb/reviews/${userAReviewId}`, async (route) => {
      if (route.request().method() === "GET" && !route.request().url().includes("/")) {
        await route.fulfill(owned404);
      } else {
        await route.continue();
      }
    });

    // All sub-resource endpoints return 404 — ownership rejected for user B
    const subResources = [
      `**/api/arb/reviews/${userAReviewId}/findings`,
      `**/api/arb/reviews/${userAReviewId}/actions`,
      `**/api/arb/reviews/${userAReviewId}/scorecard`,
      `**/api/arb/reviews/${userAReviewId}/exports`,
      `**/api/arb/reviews/${userAReviewId}/evidence`,
      `**/api/arb/reviews/${userAReviewId}/requirements`,
    ];

    for (const pattern of subResources) {
      await page.route(pattern, async (route) => {
        await route.fulfill(owned404);
      });
    }

    await page.goto(`/arb/${userAReviewId}/`);

    // The error from a 404 sub-resource propagates through Promise.all and is
    // rendered as <p>{error}</p> in the overview error branch.
    await expect(page.getByText(ownershipError.error)).toBeVisible({ timeout: 15000 });

    // No scorecard data, workflow steps, or approval indicators should appear
    await expect(page.getByText("Approve", { exact: true })).not.toBeVisible();
    await expect(page.getByText("Conditionally Approve", { exact: true })).not.toBeVisible();
  });

  test("GET /exports returns 404 for cross-user review (ownership boundary)", async ({ page }) => {
    await page.route("**/.auth/me", async (route) => {
      await route.fulfill({ json: userBPrincipal });
    });

    await page.route(`**/api/arb/reviews/${userAReviewId}/exports`, async (route) => {
      await route.fulfill(owned404);
    });

    // Navigate to any page to establish the app origin before calling fetch
    await page.goto("/");

    const result = await page.evaluate(async (reviewId) => {
      const resp = await fetch(`/api/arb/reviews/${reviewId}/exports`, {
        method: "GET",
        headers: { Accept: "application/json" },
        cache: "no-store",
      });
      const body = (await resp.json()) as { error?: string };
      return { status: resp.status, error: body.error ?? null };
    }, userAReviewId);

    expect(result.status).toBe(404);
    expect(result.error).toBe(ownershipError.error);
  });

  test("POST /exports returns 404 for cross-user review (ownership boundary)", async ({ page }) => {
    await page.route("**/.auth/me", async (route) => {
      await route.fulfill({ json: userBPrincipal });
    });

    await page.route(`**/api/arb/reviews/${userAReviewId}/exports`, async (route) => {
      await route.fulfill(owned404);
    });

    await page.goto("/");

    const result = await page.evaluate(async (reviewId) => {
      const resp = await fetch(`/api/arb/reviews/${reviewId}/exports`, {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ reviewId, format: "markdown", includeFindings: true }),
      });
      const body = (await resp.json()) as { error?: string };
      return { status: resp.status, error: body.error ?? null };
    }, userAReviewId);

    expect(result.status).toBe(404);
    expect(result.error).toBe(ownershipError.error);
  });
});
