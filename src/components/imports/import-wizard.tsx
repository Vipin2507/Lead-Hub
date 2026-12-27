"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion, useReducedMotion } from "framer-motion";
import { Check, Upload } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, type DragEvent } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorState, EmptyState } from "@/components/states/status-states";
import { Skeleton } from "@/components/ui/skeleton";
import { autoMapHeaders, leadImportFields, leadImportHeaders, type ColumnMapping } from "@/lib/imports/fields";
import { readApiError } from "@/lib/leads/client";
import { useImportStore } from "@/stores/import-store";
import { cn } from "@/lib/utils";

type ImportDetail = {
  batch: {
    id: string;
    fileName: string;
    sheetName: string | null;
    headerRow: number;
    columnMapping: ColumnMapping;
    defaultDuplicateAction: string;
    status: string;
    totalRows: number;
    processedRows: number;
    inserted: number;
    updated: number;
    skipped: number;
    failed: number;
    errorMessage: string | null;
  };
  sheets: string[];
  headers: string[];
  preview: string[][];
  counts: Record<string, number>;
  rows: Array<{
    id: string;
    rowNumber: number;
    rawData: Record<string, string>;
    outcome: string | null;
    errors: { field: string; message: string }[] | null;
    warnings: { field: string; message: string }[] | null;
    duplicateAction: string | null;
  }>;
};

type UploadResult = {
  data: {
    batch: ImportDetail["batch"];
    sheets: string[];
    previousUpload: { id: string; createdAt: string; status: string } | null;
  };
};

const steps = ["Upload", "Sheet", "Map", "Validate", "Commit"];

async function fetchImport(id: string): Promise<ImportDetail> {
  const response = await fetch(`/api/imports/${id}`);
  if (!response.ok) {
    throw new Error(await readApiError(response));
  }
  const payload = (await response.json()) as { data: ImportDetail };
  return payload.data;
}

export function ImportWizard({ maxMegabytes }: { maxMegabytes: number }) {
  const reduced = useReducedMotion();
  const queryClient = useQueryClient();
  const step = useImportStore((state) => state.step);
  const setStep = useImportStore((state) => state.setStep);
  const batchId = useImportStore((state) => state.batchId);
  const setBatchId = useImportStore((state) => state.setBatchId);
  const reset = useImportStore((state) => state.reset);
  const [dragging, setDragging] = useState(false);
  const [previous, setPrevious] = useState<UploadResult["data"]["previousUpload"]>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [duplicateAction, setDuplicateAction] = useState("skip");

  const detail = useQuery({
    queryKey: ["import", batchId],
    enabled: Boolean(batchId),
    queryFn: () => fetchImport(batchId ?? ""),
    refetchInterval: (query) => {
      const status = query.state.data?.batch.status;
      return status === "QUEUED" || status === "RUNNING" ? 1000 : false;
    },
  });

  const headers = detail.data?.headers ?? [];
  const activeMapping = useMemo(() => {
    if (Object.keys(mapping).length > 0) {
      return mapping;
    }
    if (detail.data && Object.keys(detail.data.batch.columnMapping).length > 0) {
      return detail.data.batch.columnMapping;
    }
    return autoMapHeaders(detail.data?.headers ?? []);
  }, [mapping, detail.data]);

  async function upload(file: File) {
    const body = new FormData();
    body.set("file", file);
    const response = await fetch("/api/imports", { method: "POST", body });
    if (!response.ok) {
      throw new Error(await readApiError(response));
    }
    const payload = (await response.json()) as UploadResult;
    setPrevious(payload.data.previousUpload);
    setBatchId(payload.data.batch.id);
    setStep(2);
    await queryClient.invalidateQueries({ queryKey: ["import", payload.data.batch.id] });
  }

  const uploadMutation = useMutation({
    mutationFn: upload,
    onError: (error) => toast.error(error instanceof Error ? error.message : "The file could not be uploaded."),
  });

  const mappingMutation = useMutation({
    mutationFn: async (body: Record<string, unknown>) => {
      const response = await fetch(`/api/imports/${batchId}/mapping`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        throw new Error(await readApiError(response));
      }
      return (await response.json()) as { data: ImportDetail };
    },
    onSuccess: async (payload) => {
      queryClient.setQueryData(["import", batchId], payload.data);
      setMapping(payload.data.batch.columnMapping);
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "The mapping could not be saved."),
  });

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) {
      uploadMutation.mutate(file);
    }
  }

  const counts = detail.data?.counts ?? {};
  const valid = (counts.VALID ?? 0) + (counts.WARNING ?? 0);
  const errors = (counts.ERROR ?? 0) + (counts.FAILED ?? 0);
  const duplicates = counts.DUPLICATE ?? 0;
  const finished = detail.data?.batch.status === "COMPLETED";
  const totalsMatch = Boolean(
    finished &&
      detail.data &&
      detail.data.batch.inserted + detail.data.batch.updated + detail.data.batch.skipped + detail.data.batch.failed ===
        detail.data.batch.totalRows,
  );

  return (
    <div className="grid items-start gap-phi-21 lg:grid-cols-[minmax(0,61.8fr)_minmax(0,38.2fr)]">
      <div className="flex flex-col gap-phi-21">
        <header className="flex flex-col gap-phi-8">
          <p className="text-dense font-medium text-link">Import</p>
          <h1 className="text-heading font-medium tracking-tight">Import leads</h1>
          <ol className="flex flex-wrap gap-phi-8 text-dense">
            {steps.map((label, index) => (
              <li key={label} className={cn("rounded-full px-phi-8 py-phi-4", step === index + 1 ? "bg-action text-on-action" : "text-text-muted")}>
                {index + 1}. {label}
              </li>
            ))}
          </ol>
        </header>

        {step === 1 ? (
          <motion.label
            className={cn(
              "flex min-h-40 cursor-pointer flex-col items-center justify-center gap-phi-13 rounded-control border border-dashed border-border bg-surface-raised p-phi-21 text-center",
              dragging && "border-link bg-surface-hover",
            )}
            animate={
              reduced
                ? { opacity: 1, scale: 1 }
                : dragging
                  ? { opacity: 1, scale: 1.01 }
                  : { opacity: 1, scale: 1 }
            }
            transition={{ duration: reduced ? 0 : 0.22, ease: "easeOut" }}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
          >
            <Upload className="size-5" aria-hidden="true" />
            <span className="text-body font-medium">Drop a .xlsx or .csv file</span>
            <span className="text-dense text-text-muted">Up to {maxMegabytes} MB and 50,000 rows. .xls, .xlsm, and password-protected files are rejected.</span>
            <input
              type="file"
              accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="sr-only"
              aria-label="Upload leads file"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) {
                  uploadMutation.mutate(file);
                }
              }}
            />
          </motion.label>
        ) : null}

        {step === 2 && detail.data ? (
          <motion.section
            key="sheet"
            className="flex flex-col gap-phi-13"
            initial={false}
            animate={reduced ? { opacity: 1, y: 0 } : { opacity: [0, 1], y: [8, 0] }}
            transition={{ duration: reduced ? 0 : 0.35, ease: "easeOut" }}
          >
            <label className="flex flex-col gap-phi-8 text-dense font-medium">
              Sheet
              <select
                className="h-10 rounded-control border border-border bg-surface px-phi-13"
                value={detail.data.batch.sheetName ?? ""}
                onChange={(event) => void mappingMutation.mutateAsync({ sheetName: event.target.value })}
              >
                {detail.data.sheets.map((sheet) => (
                  <option key={sheet} value={sheet}>
                    {sheet}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-phi-8 text-dense font-medium">
              Header row
              <input
                type="number"
                min={1}
                className="h-10 w-28 rounded-control border border-border bg-surface px-phi-13"
                defaultValue={detail.data.batch.headerRow}
                aria-label="Header row"
                onBlur={(event) => void mappingMutation.mutateAsync({ headerRow: Number(event.target.value) || 1 })}
              />
            </label>
            <PreviewTable headers={headers} rows={detail.data.preview} />
            <Button onClick={() => setStep(3)}>Continue to mapping</Button>
          </motion.section>
        ) : null}

        {step === 3 && detail.data ? (
          <motion.section
            key="map"
            className="flex flex-col gap-phi-13"
            initial={false}
            animate={reduced ? { opacity: 1, y: 0 } : { opacity: [0, 1], y: [8, 0] }}
            transition={{ duration: reduced ? 0 : 0.35, ease: "easeOut" }}
          >
            {headers.map((header) => (
              <label key={header} className="grid gap-phi-8 text-dense font-medium md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:items-center">
                <span className="truncate">{header}</span>
                <select
                  className="h-10 rounded-control border border-border bg-surface px-phi-8"
                  aria-label={`Map ${header}`}
                  value={activeMapping[header] ?? "ignore"}
                  onChange={(event) => setMapping({ ...activeMapping, [header]: event.target.value as ColumnMapping[string] })}
                >
                  <option value="ignore">Ignore</option>
                  {leadImportFields.map((field) => (
                    <option key={field} value={field}>
                      {leadImportHeaders[field]}
                    </option>
                  ))}
                  <option value={`custom:${header}`}>Keep as custom field</option>
                </select>
              </label>
            ))}
            <Button
              onClick={async () => {
                await mappingMutation.mutateAsync({ mapping: activeMapping, defaultDuplicateAction: duplicateAction });
                setStep(4);
              }}
              disabled={mappingMutation.isPending}
            >
              {mappingMutation.isPending ? "Validating" : "Validate rows"}
            </Button>
          </motion.section>
        ) : null}

        {step >= 4 && detail.isLoading ? <Skeleton className="h-40 w-full" /> : null}
        {step >= 4 && detail.isError ? <ErrorState /> : null}
        {step === 4 && detail.data ? (
          <motion.section
            key="validate"
            className="flex flex-col gap-phi-13"
            initial={false}
            animate={reduced ? { opacity: 1, y: 0 } : { opacity: [0, 1], y: [8, 0] }}
            transition={{ duration: reduced ? 0 : 0.35, ease: "easeOut" }}
          >
            <div className="grid gap-phi-8 sm:grid-cols-4">
              <Count label="Valid" value={valid} />
              <Count label="Warnings" value={counts.WARNING ?? 0} />
              <Count label="Errors" value={errors} />
              <Count label="Duplicates" value={duplicates} />
            </div>
            <label className="flex flex-col gap-phi-8 text-dense font-medium">
              Duplicate action
              <select
                className="h-10 rounded-control border border-border bg-surface px-phi-8"
                value={duplicateAction}
                onChange={(event) => setDuplicateAction(event.target.value)}
              >
                <option value="skip">Skip duplicates</option>
                <option value="fill">Update empty fields only</option>
                <option value="overwrite">Overwrite</option>
              </select>
            </label>
            {detail.data.rows.length === 0 ? (
              <EmptyState title="No rows" description="The file has no data rows under the chosen header." />
            ) : (
              <ul className="flex flex-col gap-phi-8">
                {detail.data.rows.map((row) => (
                  <li key={row.id} className="rounded-control border border-border p-phi-13">
                    <div className="flex items-center justify-between gap-phi-8">
                      <p className="text-dense font-medium">Row {row.rowNumber}</p>
                      <Badge tone={row.outcome === "ERROR" ? "error" : "neutral"}>{row.outcome ?? "PENDING"}</Badge>
                    </div>
                    <p className="mt-phi-8 text-dense text-text-muted">
                      {(row.errors ?? []).map((issue) => issue.message).join(" ") ||
                        (row.warnings ?? []).map((issue) => issue.message).join(" ") ||
                        String(row.rawData.email ?? row.rawData["Email ID"] ?? "")}
                    </p>
                    {row.outcome === "ERROR" || row.outcome === "WARNING" ? (
                      <div className="mt-phi-8 grid gap-phi-8 md:grid-cols-2">
                        <input
                          className="h-10 rounded-control border border-border bg-surface px-phi-8 text-dense"
                          aria-label={`Company for row ${row.rowNumber}`}
                          defaultValue={row.rawData["Company Name"] ?? row.rawData.companyName ?? ""}
                          onBlur={(event) =>
                            void fetch(`/api/imports/${batchId}/rows`, {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                rowNumber: row.rowNumber,
                                values: { ...row.rawData, "Company Name": event.target.value },
                              }),
                            }).then(() => queryClient.invalidateQueries({ queryKey: ["import", batchId] }))
                          }
                        />
                        <input
                          className="h-10 rounded-control border border-border bg-surface px-phi-8 text-dense"
                          aria-label={`Email for row ${row.rowNumber}`}
                          defaultValue={row.rawData["Email ID"] ?? row.rawData.email ?? ""}
                          onBlur={(event) =>
                            void fetch(`/api/imports/${batchId}/rows`, {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                rowNumber: row.rowNumber,
                                values: { ...row.rawData, "Email ID": event.target.value },
                              }),
                            }).then(() => queryClient.invalidateQueries({ queryKey: ["import", batchId] }))
                          }
                        />
                      </div>
                    ) : null}
                    {row.outcome === "DUPLICATE" ? (
                      <select
                        className="mt-phi-8 h-10 rounded-control border border-border bg-surface px-phi-8 text-dense"
                        aria-label={`Duplicate action for row ${row.rowNumber}`}
                        defaultValue={row.duplicateAction ?? duplicateAction}
                        onChange={(event) =>
                          void fetch(`/api/imports/${batchId}/rows`, {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ rowNumber: row.rowNumber, duplicateAction: event.target.value }),
                          }).then(() => queryClient.invalidateQueries({ queryKey: ["import", batchId] }))
                        }
                      >
                        <option value="skip">Skip</option>
                        <option value="fill">Update empty fields</option>
                        <option value="overwrite">Overwrite</option>
                      </select>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
            <Button
              onClick={async () => {
                await mappingMutation.mutateAsync({ defaultDuplicateAction: duplicateAction, mapping: activeMapping });
                const response = await fetch(`/api/imports/${batchId}/commit`, { method: "POST" });
                if (!response.ok) {
                  toast.error(await readApiError(response));
                  return;
                }
                setStep(5);
                await queryClient.invalidateQueries({ queryKey: ["import", batchId] });
              }}
            >
              Commit import
            </Button>
          </motion.section>
        ) : null}

        {step === 5 && detail.data ? (
          <motion.section
            key="commit"
            className="flex flex-col gap-phi-13"
            initial={false}
            animate={reduced ? { opacity: 1, y: 0 } : { opacity: [0, 1], y: [8, 0] }}
            transition={{ duration: reduced ? 0 : 0.35, ease: "easeOut" }}
          >
            <div className="h-2 overflow-hidden rounded-full bg-surface-hover">
              <motion.div
                className="h-full origin-left bg-action"
                initial={false}
                animate={{
                  scaleX:
                    detail.data.batch.totalRows === 0
                      ? 0
                      : Math.min(1, detail.data.batch.processedRows / detail.data.batch.totalRows),
                }}
                transition={{ duration: reduced ? 0 : 0.35, ease: "easeOut" }}
              />
            </div>
            <p className="text-dense text-text-muted">
              {detail.data.batch.status === "COMPLETED"
                ? "Import complete."
                : detail.data.batch.status === "FAILED"
                  ? detail.data.batch.errorMessage ?? "The import failed."
                  : `${detail.data.batch.processedRows} of ${detail.data.batch.totalRows} rows processed.`}
            </p>
            {finished ? (
              <motion.div
                className="flex items-center gap-phi-8 text-dense"
                initial={false}
                animate={reduced ? { opacity: 1, scale: 1 } : { opacity: [0, 1], scale: [0.96, 1] }}
                transition={{ duration: reduced ? 0 : 0.22, ease: "easeOut" }}
              >
                <Check className="size-4 text-success-fg" aria-hidden="true" />
                <span>
                  Inserted {detail.data.batch.inserted}, updated {detail.data.batch.updated}, skipped {detail.data.batch.skipped}, failed{" "}
                  {detail.data.batch.failed}.
                  {totalsMatch ? " Totals reconcile." : ""}
                </span>
              </motion.div>
            ) : null}
            <div className="flex flex-wrap gap-phi-8">
              <Button asChild variant="secondary">
                <Link href={`/imports/${detail.data.batch.id}`}>Open summary</Link>
              </Button>
              <Button variant="ghost" onClick={reset}>
                Import another file
              </Button>
            </div>
          </motion.section>
        ) : null}
      </div>

      <aside className="flex flex-col gap-phi-13">
        <Card>
          <CardHeader>
            <CardTitle>Template and history</CardTitle>
          </CardHeader>
          <CardBody className="flex flex-col gap-phi-13 text-dense text-text-muted">
            <p>Use the sample headers so the 14 columns map automatically.</p>
            <div className="flex flex-wrap gap-phi-8">
              <Button
                variant="secondary"
                onClick={async () => {
                  const response = await fetch("/api/imports/template");
                  if (!response.ok) {
                    toast.error(await readApiError(response));
                    return;
                  }
                  const blob = await response.blob();
                  const url = URL.createObjectURL(blob);
                  const link = document.createElement("a");
                  link.href = url;
                  link.download = "lead-template.xlsx";
                  link.click();
                  URL.revokeObjectURL(url);
                }}
              >
                Download template
              </Button>
              <Button asChild variant="ghost">
                <Link href="/imports">Import history</Link>
              </Button>
            </div>
            {previous ? <p>This file hash was uploaded before, on {new Date(previous.createdAt).toLocaleString()}.</p> : null}
            {detail.data ? <p>Current file: {detail.data.batch.fileName}</p> : null}
          </CardBody>
        </Card>
      </aside>
    </div>
  );
}

function Count({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-control border border-border p-phi-13">
      <p className="text-dense text-text-muted">{label}</p>
      <p className="text-subheading font-medium">{value}</p>
    </div>
  );
}

function PreviewTable({ headers, rows }: { headers: string[]; rows: string[][] }) {
  if (headers.length === 0) {
    return <EmptyState title="No header" description="Choose a header row that contains column names." />;
  }
  return (
    <div className="overflow-auto rounded-control border border-border">
      <table className="min-w-full text-dense">
        <thead className="bg-surface-hover text-left text-text-muted">
          <tr>
            {headers.map((header) => (
              <th key={header} className="px-phi-8 py-phi-8 font-medium">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index} className="border-t border-border">
              {headers.map((header, cellIndex) => (
                <td key={header} className="max-w-48 truncate px-phi-8 py-phi-8">
                  {row[cellIndex] ?? ""}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
