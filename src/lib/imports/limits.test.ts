import { afterEach, describe, expect, it } from "vitest";
import { maxImportBytes, maxImportMegabytes } from "./limits";

const keys = ["MAX_IMPORT_BYTES", "NEXT_PUBLIC_MAX_IMPORT_BYTES", "AMPLIFY_APP_URL", "AWS_EXECUTION_ENV"] as const;
const original = Object.fromEntries(keys.map((key) => [key, process.env[key]]));

afterEach(() => {
  for (const key of keys) {
    const value = original[key];
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
});

describe("maxImportBytes", () => {
  it("keeps the 20 MB local limit", () => {
    for (const key of keys) {
      delete process.env[key];
    }
    expect(maxImportBytes()).toBe(20 * 1024 * 1024);
    expect(maxImportMegabytes()).toBe(20);
  });

  it("uses the Amplify request limit when the app URL is set", () => {
    for (const key of keys) {
      delete process.env[key];
    }
    process.env.AMPLIFY_APP_URL = "https://leadhub.amplify.app";
    expect(maxImportBytes()).toBe(5 * 1024 * 1024);
    expect(maxImportMegabytes()).toBe(5);
  });

  it("honors an explicit byte limit", () => {
    process.env.MAX_IMPORT_BYTES = "5242880";
    expect(maxImportBytes()).toBe(5242880);
  });
});
