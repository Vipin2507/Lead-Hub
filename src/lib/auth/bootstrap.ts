import { hashPassword } from "@/lib/auth/password";
import { getDb } from "@/lib/db";

export async function ensureBootstrapAdmin(): Promise<void> {
  const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  const name = process.env.BOOTSTRAP_ADMIN_NAME?.trim() || "Optivexa Admin";

  if (!email || !password) {
    console.warn("Bootstrap admin was not created. Set BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD.");
    return;
  }

  if (password.length < 12) {
    console.warn("BOOTSTRAP_ADMIN_PASSWORD must be at least 12 characters.");
    return;
  }

  const existing = await getDb().user.findUnique({ where: { email } });
  if (existing) {
    return;
  }

  await getDb().user.create({
    data: {
      name,
      email,
      passwordHash: await hashPassword(password),
      role: "ADMIN",
      isActive: true,
      mustChangePassword: false,
    },
  });
}
