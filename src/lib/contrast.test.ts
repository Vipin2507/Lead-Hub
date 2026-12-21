import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  contrastFloor,
  contrastPairs,
  contrastRatio,
  rejectedContrastPairs,
  tokenRows,
} from "./tokens";

const cssPath = resolve(dirname(fileURLToPath(import.meta.url)), "../app/globals.css");
const css = readFileSync(cssPath, "utf8").toLowerCase();

describe("brand contrast", () => {
  it("keeps every shipped text pairing at or above 4.5:1", () => {
    for (const pair of contrastPairs) {
      const ratio = contrastRatio(pair.foreground, pair.background);
      expect(ratio, pair.usage).toBeGreaterThanOrEqual(contrastFloor);
    }
  });

  it("rejects white text on brand lime", () => {
    for (const pair of rejectedContrastPairs) {
      expect(contrastRatio(pair.foreground, pair.background)).toBeLessThan(contrastFloor);
    }
  });

  it("defines every token hex in the stylesheet", () => {
    for (const row of tokenRows) {
      expect(css, row.id).toContain(row.hex.toLowerCase());
    }
  });
});
