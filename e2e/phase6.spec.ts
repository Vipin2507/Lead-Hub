import { expect, test, type Page } from "@playwright/test";
import { adminCredentials, signIn } from "./helpers";

async function api<T>(page: Page, path: string, init?: { method?: string; body?: unknown }): Promise<{ status: number; body: T }> {
  return page.evaluate(
    async ({ path, init }) => {
      const response = await fetch(path, {
        method: init?.method ?? "GET",
        headers: init?.body ? { "Content-Type": "application/json" } : undefined,
        body: init?.body ? JSON.stringify(init.body) : undefined,
      });
      return { status: response.status, body: (await response.json()) as T };
    },
    { path, init },
  );
}

test("probable duplicates can be merged or marked not a duplicate", async ({ page }) => {
  const admin = adminCredentials();
  const stamp = Date.now();
  const domain = `phase6-${stamp}.test`;

  await signIn(page, admin.email, admin.password);
  await expect(page.getByRole("heading", { name: "Lead operations" })).toBeVisible();

  const first = await api<{ data: { id: string } }>(page, "/api/leads", {
    method: "POST",
    body: {
      firstName: "Ada",
      lastName: "Lovelace",
      companyName: "Phase Six Labs",
      email: `ada-a-${stamp}@${domain}`,
      website: `https://${domain}`,
    },
  });
  const second = await api<{ data: { id: string } }>(page, "/api/leads", {
    method: "POST",
    body: {
      firstName: "Ada",
      lastName: "Lovelace",
      companyName: "Phase Six Labs Pvt Ltd",
      email: `ada-b-${stamp}@${domain}`,
      website: `https://www.${domain}/`,
    },
  });
  expect(first.status).toBe(201);
  expect(second.status).toBe(201);

  const detail = await api<{ data: { duplicates: Array<{ kind: string; id?: string; match?: string }> } }>(
    page,
    `/api/leads/${first.body.data.id}`,
  );
  expect(detail.status).toBe(200);
  expect(detail.body.data.duplicates.some((item) => item.id === second.body.data.id && item.match === "probable")).toBe(
    true,
  );

  const listed = await api<{ data: Array<{ kind: string; left: { id?: string }; right: { id?: string } }> }>(
    page,
    "/api/duplicates?kind=probable&pageSize=50",
  );
  expect(listed.status).toBe(200);
  const pair = listed.body.data.find(
    (item) =>
      [item.left.id, item.right.id].includes(first.body.data.id) &&
      [item.left.id, item.right.id].includes(second.body.data.id),
  );
  expect(pair?.kind).toBe("probable");

  await page.goto("/duplicates");
  await expect(page.getByRole("heading", { name: "Review and merge" })).toBeVisible();
  await page.getByRole("button", { name: new RegExp(`ada-a-${stamp}@${domain}.*ada-b-${stamp}@${domain}|ada-b-${stamp}@${domain}.*ada-a-${stamp}@${domain}`) }).click();
  await expect(page.getByRole("button", { name: "Merge into surviving lead" })).toBeVisible();
  await page.getByRole("button", { name: `Keep ada-a-${stamp}@${domain}` }).click();
  await page.getByRole("button", { name: "Merge into surviving lead" }).click();
  await expect(page.getByText(new RegExp(`merged ada-b-${stamp}@${domain} into`))).toBeVisible();

  const archived = await api<{ data: { lead: { archivedAt: string | null } } }>(page, `/api/leads/${second.body.data.id}`);
  expect(archived.status).toBe(200);
  expect(archived.body.data.lead.archivedAt).toBeTruthy();

  const third = await api<{ data: { id: string } }>(page, "/api/leads", {
    method: "POST",
    body: {
      firstName: "Grace",
      lastName: "Hopper",
      companyName: "Dismiss Co",
      email: `grace-a-${stamp}@dismiss-${stamp}.test`,
      website: `https://dismiss-${stamp}.test`,
    },
  });
  const fourth = await api<{ data: { id: string } }>(page, "/api/leads", {
    method: "POST",
    body: {
      firstName: "Grace",
      lastName: "Hopper",
      companyName: "Dismiss Co Ltd",
      email: `grace-b-${stamp}@dismiss-${stamp}.test`,
      website: `https://dismiss-${stamp}.test`,
    },
  });
  expect(third.status).toBe(201);
  expect(fourth.status).toBe(201);

  await page.goto("/duplicates");
  await page.getByRole("button", { name: new RegExp(`grace-a-${stamp}@dismiss-${stamp}.test.*grace-b-${stamp}@dismiss-${stamp}.test|grace-b-${stamp}@dismiss-${stamp}.test.*grace-a-${stamp}@dismiss-${stamp}.test`) }).click();
  await page.getByRole("button", { name: "Not a duplicate" }).click();
  await expect(page.getByText("Marked as not a duplicate.")).toBeVisible();

  const afterDismiss = await api<{ data: Array<{ left: { id?: string }; right: { id?: string } }> }>(
    page,
    "/api/duplicates?kind=probable",
  );
  const stillThere = afterDismiss.body.data.some(
    (item) =>
      [item.left.id, item.right.id].includes(third.body.data.id) &&
      [item.left.id, item.right.id].includes(fourth.body.data.id),
  );
  expect(stillThere).toBe(false);
});
