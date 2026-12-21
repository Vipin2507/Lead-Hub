"use client";

import { useState } from "react";
import { toast } from "sonner";
import { useCurrentUser } from "@/components/auth/user-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { readApiError } from "@/lib/leads/client";
import { leadImportFields, leadImportHeaders } from "@/lib/imports/fields";

type Preview = {
  total: number;
  neverUsed: number;
  cooldown: number;
  suppressed: number;
  invalidEmail: number;
  eligible: number;
  cooldownDays: number;
};

type ExportPanelProps = {
  ids: string[];
  match?: { q?: string; filter?: string; archived?: "0" | "1"; listId?: string };
  onExported: () => void;
};

export function ExportPanel({ ids, match, onExported }: ExportPanelProps) {
  const user = useCurrentUser();
  const [purpose, setPurpose] = useState("");
  const [format, setFormat] = useState<"XLSX" | "CSV">("XLSX");
  const [columns, setColumns] = useState<string[]>([...leadImportFields]);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [overrideCooldown, setOverrideCooldown] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");
  const [busy, setBusy] = useState(false);

  function target() {
    if (ids.length > 0) {
      return { ids };
    }
    return { match: match ?? {} };
  }

  async function runPreview() {
    setBusy(true);
    const response = await fetch("/api/exports/preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...target(), overrideCooldown }),
    });
    setBusy(false);
    if (!response.ok) {
      toast.error(await readApiError(response));
      return;
    }
    const payload = (await response.json()) as { data: Preview };
    setPreview(payload.data);
  }

  async function runExport() {
    if (!purpose.trim()) {
      toast.error("Enter a purpose or campaign name.");
      return;
    }
    setBusy(true);
    const response = await fetch("/api/exports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...target(),
        purpose: purpose.trim(),
        format,
        columns,
        overrideCooldown,
        overrideReason: overrideReason.trim() || undefined,
      }),
    });
    setBusy(false);
    if (!response.ok) {
      toast.error(await readApiError(response));
      return;
    }
    const payload = (await response.json()) as { data: { id: string; rowCount: number; status: string } };
    toast.success(
      payload.data.status === "RUNNING"
        ? `Export started for ${payload.data.rowCount} leads.`
        : `Exported ${payload.data.rowCount} lead${payload.data.rowCount === 1 ? "" : "s"}.`,
    );
    onExported();
    if (payload.data.status === "COMPLETED") {
      const file = await fetch(`/api/exports/${payload.data.id}/download`);
      if (file.ok) {
        const blob = await file.blob();
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = format === "CSV" ? "leadhub-export.csv" : "leadhub-export.xlsx";
        link.click();
        URL.revokeObjectURL(url);
      }
    }
  }

  return (
    <section className="flex flex-col gap-phi-13 rounded-control border border-border bg-surface-raised p-phi-13">
      <h2 className="text-subheading font-medium">Export</h2>
      <p className="text-dense text-text-muted">
        {ids.length > 0
          ? `Exporting ${ids.length} selected lead${ids.length === 1 ? "" : "s"}`
          : "Current matching results"}
      </p>
      <Input value={purpose} onChange={(event) => setPurpose(event.target.value)} aria-label="Export purpose" placeholder="Purpose or campaign name" />
      <select
        className="h-10 rounded-control border border-border bg-surface px-phi-8 text-dense"
        value={format}
        aria-label="Export format"
        onChange={(event) => setFormat(event.target.value === "CSV" ? "CSV" : "XLSX")}
      >
        <option value="XLSX">Excel .xlsx</option>
        <option value="CSV">CSV</option>
      </select>
      <div className="grid gap-phi-8 sm:grid-cols-2">
        {leadImportFields.map((field) => (
          <label key={field} className="flex items-center gap-phi-8 text-dense">
            <input
              type="checkbox"
              checked={columns.includes(field)}
              onChange={(event) =>
                setColumns((current) =>
                  event.target.checked ? [...current, field] : current.filter((item) => item !== field),
                )
              }
            />
            {leadImportHeaders[field]}
          </label>
        ))}
      </div>
      {user.role === "ADMIN" ? (
        <label className="flex items-center gap-phi-8 text-dense">
          <input
            type="checkbox"
            checked={overrideCooldown}
            onChange={(event) => setOverrideCooldown(event.target.checked)}
          />
          Override cooldown
        </label>
      ) : null}
      {overrideCooldown ? (
        <Input
          value={overrideReason}
          onChange={(event) => setOverrideReason(event.target.value)}
          aria-label="Cooldown override reason"
          placeholder="Reason for override"
        />
      ) : null}
      <div className="flex flex-wrap gap-phi-8">
        <Button variant="secondary" disabled={busy} onClick={() => void runPreview()}>
          Check eligibility
        </Button>
        <Button disabled={busy} onClick={() => void runExport()}>
          Export
        </Button>
      </div>
      {preview ? (
        <dl className="grid gap-phi-8 text-dense sm:grid-cols-2">
          <div>
            <dt className="text-text-muted">Total</dt>
            <dd>{preview.total}</dd>
          </div>
          <div>
            <dt className="text-text-muted">Never used</dt>
            <dd>{preview.neverUsed}</dd>
          </div>
          <div>
            <dt className="text-text-muted">Used within {preview.cooldownDays} days</dt>
            <dd>{preview.cooldown}</dd>
          </div>
          <div>
            <dt className="text-text-muted">Suppressed</dt>
            <dd>{preview.suppressed}</dd>
          </div>
          <div>
            <dt className="text-text-muted">Invalid email</dt>
            <dd>{preview.invalidEmail}</dd>
          </div>
          <div>
            <dt className="text-text-muted">Eligible</dt>
            <dd>{preview.eligible}</dd>
          </div>
        </dl>
      ) : null}
    </section>
  );
}
