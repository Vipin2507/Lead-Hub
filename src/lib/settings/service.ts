import type { LiveUser } from "@/lib/auth/session";
import { writeAudit } from "@/lib/auth/audit";
import { getDb } from "@/lib/db";
import { can } from "@/lib/permissions";

export class SettingsError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

const cooldownKey = "exportCooldownDays";

export async function getCooldownDays(): Promise<number> {
  const row = await getDb().appSetting.findUnique({ where: { key: cooldownKey } });
  const parsed = Number(row?.value ?? "30");
  if (!Number.isFinite(parsed) || parsed < 1) {
    return 30;
  }
  return Math.min(365, Math.floor(parsed));
}

export async function getSettings() {
  return { exportCooldownDays: await getCooldownDays() };
}

export async function updateCooldownDays(user: LiveUser, days: number, ip: string | null) {
  if (!can(user.role, "settings:manage")) {
    throw new SettingsError("forbidden", "Only an admin can change settings.", 403);
  }
  if (!Number.isInteger(days) || days < 1 || days > 365) {
    throw new SettingsError("invalid", "Cooldown must be between 1 and 365 days.");
  }
  await getDb().appSetting.upsert({
    where: { key: cooldownKey },
    create: { key: cooldownKey, value: String(days) },
    update: { value: String(days) },
  });
  await writeAudit({
    actorId: user.id,
    action: "SETTING_UPDATED",
    entity: "AppSetting",
    entityId: cooldownKey,
    after: { exportCooldownDays: days },
    ip,
  });
  return { exportCooldownDays: days };
}
