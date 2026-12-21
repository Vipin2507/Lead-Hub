import { describe, expect, it } from "vitest";
import { escapeExportCell, isValidExportEmail } from "./formula";

describe("export cell escaping", () => {
  it("prefixes formula-like cells", () => {
    expect(escapeExportCell("=1+1")).toBe("'=1+1");
    expect(escapeExportCell("+cmd")).toBe("'+cmd");
    expect(escapeExportCell("-2")).toBe("'-2");
    expect(escapeExportCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(escapeExportCell("\tsecret")).toBe("'\tsecret");
    expect(escapeExportCell("\rsecret")).toBe("'\rsecret");
  });

  it("leaves ordinary cells unchanged", () => {
    expect(escapeExportCell("Optivexa")).toBe("Optivexa");
    expect(escapeExportCell("ada@example.com")).toBe("ada@example.com");
  });

  it("rejects invalid emails", () => {
    expect(isValidExportEmail("ada@example.com")).toBe(true);
    expect(isValidExportEmail("not-an-email")).toBe(false);
  });
});
