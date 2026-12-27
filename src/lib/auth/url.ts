export function applyAuthUrl(): void {
  if (process.env.AUTH_URL) {
    return;
  }
  const amplifyUrl = process.env.AMPLIFY_APP_URL?.replace(/\/$/, "");
  if (amplifyUrl) {
    process.env.AUTH_URL = amplifyUrl;
  }
}
