import { describe, expect, it } from "vitest";
import { accessFor, can, canReadOwned, scopeByRole } from "./permissions";

describe("role permissions", () => {
  it("limits an executive to their own records", () => {
    const executive = { id: "exec-a", role: "EXECUTIVE" as const };
    expect(scopeByRole(executive)).toEqual({ ownerId: "exec-a" });
    expect(canReadOwned(executive, "exec-a")).toBe(true);
    expect(canReadOwned(executive, "exec-b")).toBe(false);
  });

  it("lets an admin read every owner", () => {
    const admin = { id: "admin-1", role: "ADMIN" as const };
    expect(scopeByRole(admin)).toEqual({});
    expect(canReadOwned(admin, "exec-a")).toBe(true);
    expect(canReadOwned(admin, "exec-b")).toBe(true);
  });

  it("matches the role matrix", () => {
    expect(accessFor("EXECUTIVE", "leads:read")).toBe("own");
    expect(accessFor("ADMIN", "leads:read")).toBe("all");
    expect(can("EXECUTIVE", "users:manage")).toBe(false);
    expect(can("ADMIN", "users:manage")).toBe(true);
    expect(can("EXECUTIVE", "leads:reassign")).toBe(false);
    expect(can("ADMIN", "leads:reassign")).toBe(true);
    expect(can("EXECUTIVE", "suppression:add")).toBe(true);
    expect(can("EXECUTIVE", "suppression:remove")).toBe(false);
    expect(can("EXECUTIVE", "leads:purge")).toBe(false);
    expect(can("ADMIN", "leads:purge")).toBe(true);
  });
});
