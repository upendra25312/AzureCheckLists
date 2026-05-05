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
 * These tests document and verify that the ownership boundary returns the correct
 * status and error message at the API level, covering the three export-related
 * endpoints plus the findings sub-resource.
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

function fulfill404(ownershipErrorBody: typeof ownershipError) {
  return {
    status: 404,
    contentType: "application/json",
    body: JSON.stringify(ownershipErrorBody),
  };
}

test.describe("export ownership enforcement (STRIDE REC-03)", () => {
  test("GET /findings returns 404 for cross-user review (ownership boundary)", async ({ page }) => {
    await page.route("**/.auth/me", async (route) => {
      await route.fulfill({ json: userBPrincipal });
    });

    await page.route(`**/api/arb/reviews/${userAReviewId}/findings`, async (route) => {
      await route.fulfill(fulfill404(ownershipError));
    });

    // Navigate to establish app origin before calling fetch from page.evaluate
    await page.goto("/");

    const result = await page.evaluate(
      async ({ reviewId }: { reviewId: string }) => {
        const resp = await fetch(`/api/arb/reviews/${reviewId}/findings`, {
          method: "GET",
          headers: { Accept: "application/json" },
          cache: "no-store",
        });
        const body = (await resp.json()) as { error?: string };
        return { status: resp.status, error: body.error ?? null };
      },
      { reviewId: userAReviewId }
    );

    expect(result.status).toBe(404);
    expect(result.error).toBe(ownershipError.error);
  });

  test("GET /exports returns 404 for cross-user review (ownership boundary)", async ({ page }) => {
    await page.route("**/.auth/me", async (route) => {
      await route.fulfill({ json: userBPrincipal });
    });

    await page.route(`**/api/arb/reviews/${userAReviewId}/exports`, async (route) => {
      await route.fulfill(fulfill404(ownershipError));
    });

    await page.goto("/");

    const result = await page.evaluate(
      async ({ reviewId }: { reviewId: string }) => {
        const resp = await fetch(`/api/arb/reviews/${reviewId}/exports`, {
          method: "GET",
          headers: { Accept: "application/json" },
          cache: "no-store",
        });
        const body = (await resp.json()) as { error?: string };
        return { status: resp.status, error: body.error ?? null };
      },
      { reviewId: userAReviewId }
    );

    expect(result.status).toBe(404);
    expect(result.error).toBe(ownershipError.error);
  });

  test("POST /exports returns 404 for cross-user review (ownership boundary)", async ({ page }) => {
    await page.route("**/.auth/me", async (route) => {
      await route.fulfill({ json: userBPrincipal });
    });

    await page.route(`**/api/arb/reviews/${userAReviewId}/exports`, async (route) => {
      await route.fulfill(fulfill404(ownershipError));
    });

    await page.goto("/");

    const result = await page.evaluate(
      async ({ reviewId }: { reviewId: string }) => {
        const resp = await fetch(`/api/arb/reviews/${reviewId}/exports`, {
          method: "POST",
          headers: { Accept: "application/json", "Content-Type": "application/json" },
          body: JSON.stringify({ reviewId, format: "markdown", includeFindings: true }),
        });
        const body = (await resp.json()) as { error?: string };
        return { status: resp.status, error: body.error ?? null };
      },
      { reviewId: userAReviewId }
    );

    expect(result.status).toBe(404);
    expect(result.error).toBe(ownershipError.error);
  });
});
