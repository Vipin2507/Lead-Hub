import { expect, test } from "@playwright/test";
import { contrastFloor, contrastRatio } from "../src/lib/tokens";
import { adminCredentials, signIn } from "./helpers";

function hexFromCss(color: string): string {
  const match = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!match) {
    throw new Error(`Could not read a color from ${color}`);
  }
  const [, red, green, blue] = match;
  if (!red || !green || !blue) {
    throw new Error(`Could not read a color from ${color}`);
  }
  return `#${[red, green, blue]
    .map((channel) => Number(channel).toString(16).padStart(2, "0"))
    .join("")}`;
}

test.beforeEach(async ({ page }) => {
  const admin = adminCredentials();
  await signIn(page, admin.email, admin.password);
  await expect(page.getByRole("heading", { name: "Lead operations" })).toBeVisible();
});

test("shell renders the phase overview", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Lead operations" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open dashboard" })).toBeVisible();
});

test("theme toggle switches class and keeps button contrast", async ({ page }) => {
  await page.goto("/showcase");
  const html = page.locator("html");
  if (await html.evaluate((element) => element.classList.contains("dark"))) {
    await page.getByTestId("theme-toggle").click();
  }
  await page.getByTestId("theme-toggle").click();
  await expect(html).toHaveClass(/dark/);

  const dark = await page.getByTestId("primary-button").evaluate((element) => {
    const style = getComputedStyle(element);
    return { color: style.color, background: style.backgroundColor };
  });
  expect(contrastRatio(hexFromCss(dark.color), hexFromCss(dark.background))).toBeGreaterThanOrEqual(
    contrastFloor,
  );

  await page.getByTestId("theme-toggle").click();
  await expect(html).not.toHaveClass(/dark/);

  const light = await page.getByTestId("primary-button").evaluate((element) => {
    const style = getComputedStyle(element);
    return { color: style.color, background: style.backgroundColor };
  });
  expect(contrastRatio(hexFromCss(light.color), hexFromCss(light.background))).toBeGreaterThanOrEqual(
    contrastFloor,
  );
});

test("stored theme is applied without a manual toggle", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("theme", "dark");
  });
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/dark/);
});

test("reduced motion shortens transitions", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const duration = await page.getByTestId("theme-toggle").evaluate((element) => {
    return getComputedStyle(element).transitionDuration;
  });
  const milliseconds = duration.split(",").map((part) => {
    const value = Number.parseFloat(part);
    return part.includes("ms") ? value : value * 1000;
  });
  expect(Math.max(...milliseconds)).toBeLessThan(20);
});

test("phone navigation opens", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "phone", "phone viewport only");
  await page.goto("/");
  await expect(page.getByRole("complementary", { name: "Sidebar" })).toBeHidden();
  await page.getByTestId("open-nav").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("dialog").getByRole("link", { name: "Design system" }).click();
  await expect(page).toHaveURL(/\/showcase$/);
});
