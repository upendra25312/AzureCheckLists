import { expect, test } from "@playwright/test";

const anonymousPayload = { clientPrincipal: null } as const;

const signedInPayload = {
  clientPrincipal: {
    identityProvider: "aad",
    userId: "cta-user-1",
    userDetails: "architect@contoso.com",
    userRoles: ["anonymous", "authenticated"]
  }
} as const;

test.describe("homepage Get Started CTA", () => {
  test("routes anonymous users to SWA login with /arb redirect", async ({ page }) => {
    await page.route("**/.auth/me", async (route) => {
      await route.fulfill({ json: anonymousPayload });
    });

    await page.goto("/");

    const getStartedLink = page.getByRole("link", { name: "Get Started", exact: true }).first();
    await expect(getStartedLink).toBeVisible();
    await expect(getStartedLink).toHaveAttribute(
      "href",
      /\/\.auth\/login\/aad\?post_login_redirect_uri=.*%2Farb/
    );
  });

  test("routes signed-in users directly to /arb", async ({ page }) => {
    await page.route("**/.auth/me", async (route) => {
      await route.fulfill({ json: signedInPayload });
    });

    await page.goto("/");

    const getStartedLink = page.getByRole("link", { name: "Get Started", exact: true }).first();
    await expect(getStartedLink).toBeVisible();
    await expect(getStartedLink).toHaveAttribute("href", "/arb");
  });
});
