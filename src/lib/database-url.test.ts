import { afterEach, describe, expect, it } from "vitest";
import { databaseUrl } from "./database-url";

const original = process.env.DATABASE_URL;

afterEach(() => {
  if (original === undefined) {
    delete process.env.DATABASE_URL;
  } else {
    process.env.DATABASE_URL = original;
  }
});

describe("databaseUrl", () => {
  it("leaves local and private hosts unchanged", () => {
    process.env.DATABASE_URL = "postgresql://optivexa:optivexa@localhost:5432/leadhub?schema=public";
    expect(databaseUrl()).toBe("postgresql://optivexa:optivexa@localhost:5432/leadhub?schema=public");

    process.env.DATABASE_URL = "postgresql://optivexa:optivexa@postgres:5432/leadhub?schema=public";
    expect(databaseUrl()).toBe("postgresql://optivexa:optivexa@postgres:5432/leadhub?schema=public");

    process.env.DATABASE_URL = "postgresql://leadhub:secret@dpg-internal-a/leadhub";
    expect(databaseUrl()).toBe("postgresql://leadhub:secret@dpg-internal-a/leadhub");
  });

  it("requires SSL for public hosts", () => {
    process.env.DATABASE_URL = "postgresql://leadhub:secret@dpg-example.oregon-postgres.render.com/leadhub";
    expect(databaseUrl()).toContain("sslmode=require");
  });
});
