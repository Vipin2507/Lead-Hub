import { describe, expect, it } from "vitest";
import { cellText } from "./cell";
import { autoMapHeaders } from "./fields";

describe("autoMapHeaders", () => {
  it("maps the sample headers and common email synonyms", () => {
    const mapping = autoMapHeaders([
      "First Name",
      "Last Name",
      "Company Name",
      "Email ID",
      "Industry",
      "Website",
      "Employee Count",
      "Gaps & Findings",
      "POC",
      "Designation",
      "POC LinkedIn",
      "Company LinkedIn",
      "Possible solutions",
      "Template SR No.",
    ]);

    expect(Object.values(mapping).filter((value) => value !== "ignore")).toHaveLength(14);
    expect(mapping["Email ID"]).toBe("email");
    expect(autoMapHeaders(["E-mail"])["E-mail"]).toBe("email");
    expect(autoMapHeaders(["Email"])["Email"]).toBe("email");
  });
});

describe("cellText", () => {
  it("reads formula results, hyperlinks, and rich text", () => {
    expect(cellText({ formula: "A1", result: "  Acme  " })).toBe("Acme");
    expect(cellText({ text: "Open", hyperlink: "https://acme.example" })).toBe("Open");
    expect(cellText({ richText: [{ text: "Hello " }, { text: "World" }] })).toBe("Hello World");
  });
});
