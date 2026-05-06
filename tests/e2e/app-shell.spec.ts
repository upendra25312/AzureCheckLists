import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

const signedOutPrincipal = {
  clientPrincipal: null
};

const adminPrincipal = {
  clientPrincipal: {
    identityProvider: "aad",
    userId: "admin-1",
    userDetails: "admin@contoso.com",
    userRoles: ["anonymous", "authenticated", "admin"]
  }
};

const SITE_BRAND = "Rackspace Cloud Architecture Review Intelligence";

async function expectSharedShell(page: Page, activeLabels: string[]) {
  await expect(page.getByRole("link", { name: SITE_BRAND, exact: true })).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Primary sections" });
  const navLinks = nav.getByRole("link");
  await expect(navLinks).toHaveCount(3);
  await expect(navLinks.nth(0)).toHaveText("Architecture Review");
  await expect(navLinks.nth(1)).toHaveText("Azure Service Explorer");
  await expect(navLinks.nth(2)).toHaveText("Demo");

  for (const label of activeLabels) {
    await expect(nav.getByRole("link", { name: label, exact: true })).toHaveAttribute("aria-current", "page");
  }
}

async function expectHeaderSignInLink(page: Page) {
  const signInLink = page.getByRole("link", { name: "Microsoft", exact: true }).first();
  await expect(signInLink).toBeVisible();
  await expect(signInLink).toHaveAttribute(
    "href",
    /\/\.auth\/login\/aad\?post_login_redirect_uri=/
  );
}

test.describe("shared app shell", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/.auth/me", async (route) => {
      await route.fulfill({ json: signedOutPrincipal });
    });
  });

  test("renders the shared review intelligence shell on public workflow routes", async ({ page }) => {
    await page.goto("/arb");
    await expectSharedShell(page, ["Architecture Review"]);
    await expectHeaderSignInLink(page);

    await page.goto("/services");
    await expectSharedShell(page, ["Azure Service Explorer"]);
    await expectHeaderSignInLink(page);

    await page.goto("/decision-center", { waitUntil: "domcontentloaded" });
    await expectSharedShell(page, ["Architecture Review"]);
    await expectHeaderSignInLink(page);

    await page.goto("/data-health");
    await expectSharedShell(page, []);
    await expectHeaderSignInLink(page);
  });

  test("keeps the shared shell on the admin route and shows signed-in user details", async ({
    page
  }) => {
    await page.route("**/.auth/me", async (route) => {
      await route.fulfill({ json: adminPrincipal });
    });

    await page.goto("/admin/copilot");

    await expect(page.getByRole("link", { name: SITE_BRAND, exact: true })).toBeVisible();
    const navLinks = page.getByRole("navigation", { name: "Primary sections" }).getByRole("link");
    await expect(navLinks).toHaveCount(3);
    await expect(page.getByText("admin@contoso.com", { exact: true }).first()).toBeVisible();
  });

  test("keeps the shared shell usable on a mobile viewport", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/services");

    await expectSharedShell(page, []);
    await expectHeaderSignInLink(page);
  });

  test("keeps keyboard focus visible through the shared shell navigation", async ({ page }) => {
    await page.goto("/services");

    const brandLink = page.getByRole("link", { name: SITE_BRAND, exact: true });
    const archReviewLink = page.getByRole("link", { name: "Architecture Review", exact: true });

    await page.keyboard.press("Tab");
    await expect(brandLink).toBeFocused();

    const brandOutline = await brandLink.evaluate((element) => {
      const styles = window.getComputedStyle(element);
      return {
        outlineStyle: styles.outlineStyle,
        outlineWidth: styles.outlineWidth
      };
    });

    expect(brandOutline.outlineStyle).not.toBe("none");
    expect(brandOutline.outlineWidth).not.toBe("0px");

    await page.keyboard.press("Tab");
    await expect(archReviewLink).toBeFocused();
  });
});
