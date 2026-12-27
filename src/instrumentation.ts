export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") {
    return;
  }

  const { applyAuthUrl } = await import("@/lib/auth/url");
  applyAuthUrl();

  try {
    const { ensureBootstrapAdmin } = await import("@/lib/auth/bootstrap");
    await ensureBootstrapAdmin();
  } catch (error) {
    console.error("Could not prepare the bootstrap admin.", error);
  }
}
