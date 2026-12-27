import { afterEach, describe, expect, it } from "vitest";
import { applyAuthUrl } from "./url";

const originalAuthUrl = process.env.AUTH_URL;
const originalAmplifyUrl = process.env.AMPLIFY_APP_URL;

afterEach(() => {
  if (originalAuthUrl === undefined) {
    delete process.env.AUTH_URL;
  } else {
    process.env.AUTH_URL = originalAuthUrl;
  }
  if (originalAmplifyUrl === undefined) {
    delete process.env.AMPLIFY_APP_URL;
  } else {
    process.env.AMPLIFY_APP_URL = originalAmplifyUrl;
  }
});

describe("applyAuthUrl", () => {
  it("keeps an explicit AUTH_URL", () => {
    process.env.AUTH_URL = "https://leads.example.com";
    process.env.AMPLIFY_APP_URL = "https://leadhub.amplify.app";
    applyAuthUrl();
    expect(process.env.AUTH_URL).toBe("https://leads.example.com");
  });

  it("uses the Amplify origin when AUTH_URL is unset", () => {
    delete process.env.AUTH_URL;
    process.env.AMPLIFY_APP_URL = "https://leadhub.amplify.app/";
    applyAuthUrl();
    expect(process.env.AUTH_URL).toBe("https://leadhub.amplify.app");
  });
});
