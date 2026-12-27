"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useVirtualizer } from "@tanstack/react-virtual";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useCurrentUser } from "@/components/auth/user-provider";
import { ExportPanel } from "@/components/exports/export-panel";
import { LeadDialog } from "@/components/leads/lead-dialog";
import { LeadFilters } from "@/components/leads/lead-filters";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState, ErrorState } from "@/components/states/status-states";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { readApiError } from "@/lib/leads/client";
import {
  cellValue,
  columnWidth,
  defaultColumnState,
  parseColumnState,
  visibleColumns,
  type LeadColumnId,
} from "@/lib/leads/columns";
import type { PublicLead } from "@/lib/leads/service";
import {
  emptyFilterDocument,
  parseFilterDocument,
  type ColumnState,
  type FilterDocument,
} from "@/lib/schemas/filter";
import { leadStatusLabels } from "@/lib/analytics/query";
import { leadStatuses } from "@/lib/schemas/lead";
import { useLeadStore } from "@/stores/lead-store";

type LeadsResponse = {
  data: PublicLead[];
  meta: { total: number; page: number; pageSize: number; pageCount: number };
};

type SavedView = {
  id: string;
  name: string;
  filterJson: FilterDocument;
  columnState: ColumnState;
};

async function fetchLeads(search: string): Promise<LeadsResponse> {
  const response = await fetch(`/api/leads?${search}`);
  if (!response.ok) {
    throw new Error(await readApiError(response));
  }
  return (await response.json()) as LeadsResponse;
}

function readFilter(raw: string | null): FilterDocument {
  try {
    return parseFilterDocument(raw ?? undefined);
  } catch {
    return emptyFilterDocument;
  }
}

export function LeadsWorkspace() {
  const user = useCurrentUser();
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const page = searchParams.get("page") ?? "1";
  const sort = searchParams.get("sort") ?? "updatedAt";
  const dir = searchParams.get("dir") ?? "desc";
  const sorts = searchParams.get("sorts") ?? "";
  const archived = searchParams.get("archived") ?? "0";
  const q = searchParams.get("q") ?? "";
  const filterRaw = searchParams.get("filter");
  const listId = searchParams.get("listId") ?? "";
  const document = useMemo(() => readFilter(filterRaw), [filterRaw]);
  const columnState = useMemo(() => parseColumnState(searchParams.get("cols")), [searchParams]);
  const columns = useMemo(() => visibleColumns(columnState), [columnState]);
  const query = new URLSearchParams({ page, sort, dir, archived, pageSize: "50" });
  if (sorts) query.set("sorts", sorts);
  if (q) query.set("q", q);
  if (filterRaw) query.set("filter", filterRaw);
  if (listId) query.set("listId", listId);
  const queryString = query.toString();
  const leadsQuery = useQuery({
    queryKey: ["leads", queryString],
    queryFn: () => fetchLeads(queryString),
  });
  const viewsQuery = useQuery({
    queryKey: ["saved-views"],
    queryFn: async () => {
      const response = await fetch("/api/saved-views");
      if (!response.ok) {
        throw new Error(await readApiError(response));
      }
      return ((await response.json()) as { data: SavedView[] }).data;
    },
  });
  const selectedIds = useLeadStore((state) => state.selectedIds);
  const toggleSelected = useLeadStore((state) => state.toggleSelected);
  const setSelected = useLeadStore((state) => state.setSelected);
  const clearSelected = useLeadStore((state) => state.clearSelected);
  const drawerId = useLeadStore((state) => state.drawerId);
  const setDrawerId = useLeadStore((state) => state.setDrawerId);
  const [paste, setPaste] = useState("");
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [bulkStatus, setBulkStatus] = useState("CONTACTED");
  const [searchDraft, setSearchDraft] = useState(q);
  const [viewName, setViewName] = useState("");
  const [listName, setListName] = useState("");
  const [contactDate, setContactDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [contactTemplate, setContactTemplate] = useState("");
  const templatesQuery = useQuery({
    queryKey: ["templates", "active"],
    queryFn: async () => {
      const response = await fetch("/api/admin/templates");
      if (!response.ok) {
        throw new Error(await readApiError(response));
      }
      return ((await response.json()) as { data: { srNo: string; name: string; isActive: boolean }[] }).data.filter(
        (item) => item.isActive,
      );
    },
  });
  const scrollRef = useRef<HTMLDivElement>(null);
  const rows = useMemo(() => leadsQuery.data?.data ?? [], [leadsQuery.data]);
  const filterKey = `${q}|${filterRaw ?? ""}|${sorts}|${sort}|${dir}|${archived}|${listId}`;
  const previousFilter = useRef(filterKey);
  // TanStack Virtual returns functions the React compiler cannot memoize.
  // eslint-disable-next-line react-hooks/incompatible-library -- library boundary
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 48,
    overscan: 8,
  });
  const gridTemplate = `40px ${columns.map((column) => `${columnWidth(columnState, column)}px`).join(" ")}`;

  useEffect(() => {
    setSearchDraft(q);
  }, [q]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      if (searchDraft.trim() === q) {
        return;
      }
      writeParams((next) => {
        if (searchDraft.trim()) {
          next.set("q", searchDraft.trim());
        } else {
          next.delete("q");
        }
      });
    }, 250);
    return () => window.clearTimeout(handle);
    // writeParams closes over the latest search params.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- debounce search into the URL
  }, [searchDraft, q]);

  useEffect(() => {
    if (previousFilter.current !== filterKey) {
      previousFilter.current = filterKey;
      clearSelected();
    }
  }, [filterKey, clearSelected]);

  const bulk = useMutation({
    mutationFn: async (body: Record<string, unknown>) => {
      const response = await fetch("/api/leads/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        throw new Error(await readApiError(response));
      }
    },
    onSuccess: async () => {
      clearSelected();
      await queryClient.invalidateQueries({ queryKey: ["leads"] });
    },
  });

  function writeParams(mutate: (next: URLSearchParams) => void, resetPage = true) {
    const current = typeof window === "undefined" ? searchParams.toString() : window.location.search;
    const next = new URLSearchParams(current);
    mutate(next);
    if (resetPage) {
      next.set("page", "1");
    }
    router.push(`/leads?${next.toString()}`);
  }

  function setParam(key: string, value: string) {
    writeParams((next) => {
      next.set(key, value);
    }, key !== "page");
  }

  function applyFilter(nextDocument: FilterDocument) {
    writeParams((next) => {
      if (nextDocument.groups.length === 0 && !nextDocument.search) {
        next.delete("filter");
      } else {
        next.set("filter", JSON.stringify(nextDocument));
      }
    });
  }

  function applyColumns(next: ColumnState) {
    writeParams((params) => {
      params.set("cols", JSON.stringify(next));
    }, false);
  }

  function toggleSort(field: string, additive: boolean) {
    const current = sorts
      ? sorts.split(",").map((part) => {
          const [name, direction] = part.split(":");
          return { field: name ?? "", dir: direction === "asc" ? "asc" : "desc" };
        })
      : [{ field: sort, dir }];
    const existing = current.find((item) => item.field === field);
    let next = current;
    if (additive) {
      if (existing) {
        next = current.map((item) =>
          item.field === field ? { field, dir: item.dir === "asc" ? "desc" : "asc" } : item,
        );
      } else {
        next = [...current, { field, dir: "asc" }];
      }
    } else {
      next = [{ field, dir: existing?.dir === "asc" ? "desc" : "asc" }];
    }
    writeParams((params) => {
      params.set("sorts", next.map((item) => `${item.field}:${item.dir}`).join(","));
      params.set("sort", next[0]?.field ?? "updatedAt");
      params.set("dir", next[0]?.dir ?? "desc");
    });
  }

  async function submitPaste() {
    const lines = paste
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    let created = 0;
    for (const line of lines) {
      const cells = line.split("\t");
      const response = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: cells[0] ?? "",
          lastName: cells[1] ?? "",
          companyName: cells[2] ?? "",
          email: cells[3] ?? "",
          industry: cells[4] ?? "",
          website: cells[5] ?? "",
          employeeCountRaw: cells[6] ?? "",
          gapsFindings: cells[7] ?? "",
          poc: cells[8] ?? "",
          designation: cells[9] ?? "",
          pocLinkedin: cells[10] ?? "",
          companyLinkedin: cells[11] ?? "",
          possibleSolutions: cells[12] ?? "",
          templateSrNo: cells[13] ?? "",
        }),
      });
      if (!response.ok) {
        toast.error(await readApiError(response));
        break;
      }
      created += 1;
    }
    if (created > 0) {
      setPaste("");
      toast.success(`${created} lead${created === 1 ? "" : "s"} added.`);
      await queryClient.invalidateQueries({ queryKey: ["leads"] });
    }
  }

  async function selectAllMatching() {
    const response = await fetch(`/api/leads/ids?${queryString}`);
    if (!response.ok) {
      toast.error(await readApiError(response));
      return;
    }
    const payload = (await response.json()) as { data: string[]; meta: { total: number } };
    setSelected(payload.data);
    toast.success(`${payload.meta.total} matching lead${payload.meta.total === 1 ? "" : "s"} selected.`);
  }

  async function saveView() {
    if (!viewName.trim()) {
      toast.error("Name the view.");
      return;
    }
    const response = await fetch("/api/saved-views", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: viewName.trim(),
        filterJson: { ...document, search: q || undefined },
        columnState,
      }),
    });
    if (!response.ok) {
      toast.error(await readApiError(response));
      return;
    }
    setViewName("");
    toast.success("View saved.");
    await queryClient.invalidateQueries({ queryKey: ["saved-views"] });
  }

  async function createList(from: "selection" | "filter" | "smart") {
    if (!listName.trim()) {
      toast.error("Name the list.");
      return;
    }
    const body =
      from === "smart"
        ? { name: listName.trim(), type: "SMART", filterJson: { ...document, search: q || undefined } }
        : from === "filter"
          ? {
              name: listName.trim(),
              type: "STATIC",
              fromFilter: true,
              query: { q: q || undefined, filter: document, archived, listId: listId || undefined },
            }
          : { name: listName.trim(), type: "STATIC", leadIds: selectedIds };
    const response = await fetch("/api/lists", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      toast.error(await readApiError(response));
      return;
    }
    const payload = (await response.json()) as { data: { id: string } };
    setListName("");
    toast.success("List created.");
    await queryClient.invalidateQueries({ queryKey: ["lists"] });
    router.push(`/lists/${payload.data.id}`);
  }

  const total = leadsQuery.data?.meta.total ?? 0;

  return (
    <div className="flex flex-col gap-phi-8">
      <header className="flex flex-col gap-phi-8 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-baseline gap-phi-8">
          <h1 className="text-subheading font-medium tracking-tight">Lead table</h1>
          <p className="text-dense text-text-muted">
            {leadsQuery.data ? `${total} lead${total === 1 ? "" : "s"}` : "Loading leads"}
          </p>
        </div>
        <div className="flex flex-wrap gap-phi-8">
          <Button asChild>
            <Link href="/leads/new">Add lead</Link>
          </Button>
          {user.role === "ADMIN" ? (
            <Button variant="secondary" onClick={() => setParam("archived", archived === "1" ? "0" : "1")}>
              {archived === "1" ? "Show active" : "Show archived"}
            </Button>
          ) : null}
        </div>
      </header>

      <LeadFilters
        search={searchDraft}
        document={document}
        onSearch={setSearchDraft}
        onChange={applyFilter}
      />

      <div className="flex flex-col gap-phi-8 rounded-control border border-border bg-surface-raised p-phi-8 shadow-card">
        <div className="flex flex-col gap-phi-8 lg:flex-row lg:flex-wrap lg:items-center">
          <Select
            className="lg:w-48"
            defaultValue=""
            aria-label="Saved views"
            onChange={(event) => {
              const view = viewsQuery.data?.find((item) => item.id === event.target.value);
              if (!view) {
                return;
              }
              writeParams((next) => {
                next.set("filter", JSON.stringify(view.filterJson));
                if (view.filterJson.search) {
                  next.set("q", view.filterJson.search);
                } else {
                  next.delete("q");
                }
                next.set("cols", JSON.stringify(view.columnState));
              });
            }}
          >
            <option value="">Saved views</option>
            {(viewsQuery.data ?? []).map((view) => (
              <option key={view.id} value={view.id}>
                {view.name}
              </option>
            ))}
          </Select>
          <Input
            className="lg:w-44"
            value={viewName}
            onChange={(event) => setViewName(event.target.value)}
            aria-label="View name"
            placeholder="View name"
          />
          <Button variant="secondary" onClick={() => void saveView()}>
            Save view
          </Button>
          <Button
            type="button"
            variant="secondary"
            aria-expanded={columnsOpen}
            onClick={() => setColumnsOpen((current) => !current)}
          >
            Columns
          </Button>
          {total > 0 ? (
            <Button variant="secondary" onClick={() => void selectAllMatching()}>
              Select all {total} matching
            </Button>
          ) : null}
          <Input
            className="lg:w-44"
            value={listName}
            onChange={(event) => setListName(event.target.value)}
            aria-label="List name"
            placeholder="List name"
          />
          <Button variant="secondary" disabled={selectedIds.length === 0} onClick={() => void createList("selection")}>
            List from selection
          </Button>
          <Button variant="secondary" onClick={() => void createList("filter")}>
            List from results
          </Button>
          <Button variant="secondary" onClick={() => void createList("smart")}>
            Smart list
          </Button>
        </div>
        {columnsOpen ? (
          <div className="flex max-h-64 flex-col gap-phi-8 overflow-auto rounded-control border border-border bg-surface p-phi-13">
            {(columnState.order.length ? columnState.order : defaultColumnState.order).map((id, index, order) => {
              const label = visibleColumns({ ...defaultColumnState, hidden: [] }).find((column) => column.id === id)?.label ?? id;
              return (
                <div key={id} className="flex flex-wrap items-center gap-phi-8 text-dense">
                  <label className="flex min-w-36 items-center gap-phi-8">
                    <Checkbox
                      checked={!columnState.hidden.includes(id)}
                      onChange={(event) => {
                        const hidden = event.target.checked
                          ? columnState.hidden.filter((item) => item !== id)
                          : [...columnState.hidden, id];
                        applyColumns({ ...columnState, hidden });
                      }}
                    />
                    {label}
                  </label>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={index === 0}
                    onClick={() => {
                      const next = [...order];
                      const current = next[index];
                      const previous = next[index - 1];
                      if (!current || !previous) return;
                      next[index - 1] = current;
                      next[index] = previous;
                      applyColumns({ ...columnState, order: next });
                    }}
                  >
                    Up
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={index === order.length - 1}
                    onClick={() => {
                      const next = [...order];
                      const current = next[index];
                      const following = next[index + 1];
                      if (!current || !following) return;
                      next[index + 1] = current;
                      next[index] = following;
                      applyColumns({ ...columnState, order: next });
                    }}
                  >
                    Down
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      const pinned = columnState.pinned.includes(id)
                        ? columnState.pinned.filter((item) => item !== id)
                        : [...columnState.pinned, id];
                      applyColumns({ ...columnState, pinned });
                    }}
                  >
                    {columnState.pinned.includes(id) ? "Unpin" : "Pin"}
                  </Button>
                  <input
                    type="range"
                    min={80}
                    max={420}
                    value={columnState.widths[id] ?? 160}
                    aria-label={`Resize ${id}`}
                    onChange={(event) =>
                      applyColumns({
                        ...columnState,
                        widths: { ...columnState.widths, [id]: Number(event.target.value) },
                      })
                    }
                  />
                </div>
              );
            })}
          </div>
        ) : null}
      </div>

      {selectedIds.length > 0 ? (
        <div className="flex flex-wrap items-center gap-phi-8 rounded-control border border-border bg-surface-raised p-phi-8 shadow-card">
          <p className="text-dense">{selectedIds.length} selected</p>
          {selectedIds.length > 0 ? (
            <>
              <Select
                className="w-auto"
                value={bulkStatus}
                onChange={(event) => setBulkStatus(event.target.value)}
                aria-label="Bulk status"
              >
                {leadStatuses.map((status) => (
                  <option key={status} value={status}>
                    {leadStatusLabels[status]}
                  </option>
                ))}
              </Select>
              <Button
                variant="secondary"
                onClick={() => bulk.mutate({ ids: selectedIds, action: "status", status: bulkStatus })}
              >
                Set status
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  const industry = window.prompt("Industry for the selected leads");
                  if (industry) {
                    bulk.mutate({ ids: selectedIds, action: "edit", fields: { industry } });
                  }
                }}
              >
                Bulk edit industry
              </Button>
              {archived === "1" && user.role === "ADMIN" ? (
                <Button variant="secondary" onClick={() => bulk.mutate({ ids: selectedIds, action: "restore" })}>
                  Restore
                </Button>
              ) : (
                <Button
                  variant="destructive"
                  onClick={() => {
                    if (window.confirm("Archive the selected leads?")) {
                      bulk.mutate(
                        { ids: selectedIds, action: "archive" },
                        {
                          onSuccess: () => {
                            toast.success("Leads archived.", {
                              action:
                                user.role === "ADMIN"
                                  ? {
                                      label: "Undo",
                                      onClick: () => {
                                        void fetch("/api/leads/bulk", {
                                          method: "POST",
                                          headers: { "Content-Type": "application/json" },
                                          body: JSON.stringify({ ids: selectedIds, action: "restore" }),
                                        }).then(async (response) => {
                                          if (!response.ok) {
                                            toast.error(await readApiError(response));
                                            return;
                                          }
                                          toast.success("Archive undone.");
                                          await queryClient.invalidateQueries({ queryKey: ["leads"] });
                                        });
                                      },
                                    }
                                  : undefined,
                            });
                          },
                        },
                      );
                    }
                  }}
                >
                  Archive
                </Button>
              )}
            </>
          ) : null}
          {selectedIds.length > 0 ? (
            <>
              <DatePicker
                value={contactDate}
                onChange={setContactDate}
                aria-label="Contact date"
                className="w-40"
              />
              <Select
                className="w-auto min-w-40"
                value={contactTemplate}
                aria-label="Contact template"
                onChange={(event) => setContactTemplate(event.target.value)}
              >
                <option value="">No template</option>
                {(templatesQuery.data ?? []).map((template) => (
                  <option key={template.srNo} value={template.srNo}>
                    {template.srNo} · {template.name}
                  </option>
                ))}
              </Select>
              <Button
                variant="secondary"
                onClick={async () => {
                  const response = await fetch("/api/leads/contact", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      ids: selectedIds,
                      occurredAt: contactDate,
                      templateSrNo: contactTemplate || undefined,
                    }),
                  });
                  if (!response.ok) {
                    toast.error(await readApiError(response));
                    return;
                  }
                  toast.success("Marked as contacted.");
                  clearSelected();
                  await queryClient.invalidateQueries({ queryKey: ["leads"] });
                }}
              >
                Mark as contacted
              </Button>
            </>
          ) : null}
        </div>
      ) : null}

      {leadsQuery.isLoading ? <Skeleton className="h-40 w-full" /> : null}
      {leadsQuery.isError ? <ErrorState /> : null}
      {leadsQuery.data && rows.length === 0 ? (
        <EmptyState
          title={q || filterRaw || listId ? "No matching leads" : "No leads yet"}
          description={
            q || filterRaw || listId
              ? "Change the search or filters. This table only shows records you are allowed to see."
              : "Import a spreadsheet or add a lead to get started."
          }
          action={
            <Button asChild>
              <Link href="/leads/new">Add a lead</Link>
            </Button>
          }
        />
      ) : null}

      {rows.length > 0 ? (
        <>
          <div className="hidden overflow-hidden rounded-control border border-border bg-surface-raised shadow-card lg:block">
            <div ref={scrollRef} className="max-h-[min(640px,calc(100dvh-18rem))] overflow-auto">
              <div
                className="sticky top-0 z-10 grid min-w-max gap-phi-8 bg-surface-hover px-phi-13 py-phi-8 text-dense text-text-muted"
                style={{ gridTemplateColumns: gridTemplate }}
              >
                <Checkbox
                  aria-label="Select all leads on this page"
                  checked={rows.length > 0 && rows.every((lead) => selectedIds.includes(lead.id))}
                  onChange={(event) => setSelected(event.target.checked ? rows.map((lead) => lead.id) : [])}
                />
                {columns.map((column) => (
                  <button
                    key={column.id}
                    type="button"
                    className={`truncate text-left ${columnState.pinned.includes(column.id) ? "sticky left-10 bg-surface-hover" : ""}`}
                    onClick={(event) => column.sortField && toggleSort(column.sortField, event.shiftKey)}
                  >
                    {column.label}
                  </button>
                ))}
              </div>
              <div className="relative min-w-max" style={{ height: virtualizer.getTotalSize() }}>
                {virtualizer.getVirtualItems().map((item) => {
                  const lead = rows[item.index];
                  if (!lead) {
                    return null;
                  }
                  return (
                    <div
                      key={lead.id}
                      className="absolute left-0 grid w-full min-w-max cursor-pointer items-center gap-phi-8 border-t border-border px-phi-13 text-dense transition-colors duration-150 hover:bg-surface-hover"
                      style={{
                        height: item.size,
                        transform: `translateY(${item.start}px)`,
                        gridTemplateColumns: gridTemplate,
                      }}
                      onClick={() => setDrawerId(lead.id)}
                    >
                      <span onClick={(event) => event.stopPropagation()}>
                        <Checkbox
                          aria-label={`Select ${lead.companyName}`}
                          checked={selectedIds.includes(lead.id)}
                          onChange={() => toggleSelected(lead.id)}
                        />
                      </span>
                      {columns.map((column) => (
                        <LeadCell
                          key={column.id}
                          lead={lead}
                          columnId={column.id}
                          pinned={columnState.pinned.includes(column.id)}
                        />
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-phi-8 lg:hidden">
            {rows.map((lead) => (
              <article
                key={lead.id}
                className="cursor-pointer rounded-control border border-border bg-surface-raised p-phi-13 shadow-card"
                onClick={() => setDrawerId(lead.id)}
              >
                <div className="flex items-start justify-between gap-phi-8">
                  <div>
                    <p className="font-medium">{lead.companyName}</p>
                    <p className="text-dense text-text-muted">{lead.email}</p>
                  </div>
                  <Badge tone="neutral">{leadStatusLabels[lead.status]}</Badge>
                </div>
                <p className="mt-phi-4 text-dense text-text-muted">
                  {[lead.industry, lead.poc, lead.designation].filter(Boolean).join(" · ") || "Open for full details"}
                </p>
              </article>
            ))}
          </div>
        </>
      ) : null}

      {leadsQuery.data && leadsQuery.data.meta.pageCount > 1 ? (
        <div className="flex items-center gap-phi-8">
          <Button
            variant="secondary"
            disabled={Number(page) <= 1}
            onClick={() => setParam("page", String(Number(page) - 1))}
          >
            Previous
          </Button>
          <p className="text-dense text-text-muted">
            Page {leadsQuery.data.meta.page} of {leadsQuery.data.meta.pageCount}
          </p>
          <Button
            variant="secondary"
            disabled={Number(page) >= leadsQuery.data.meta.pageCount}
            onClick={() => setParam("page", String(Number(page) + 1))}
          >
            Next
          </Button>
        </div>
      ) : null}

      {total > 0 ? (
        <section className="rounded-control border border-border bg-surface-raised shadow-card">
          <button
            type="button"
            className="flex w-full items-center justify-between px-phi-13 py-phi-8 text-left"
            aria-expanded={exportOpen}
            onClick={() => setExportOpen((current) => !current)}
          >
            <span className="text-body font-medium">Export</span>
            <span className="text-dense text-text-muted">{exportOpen ? "Hide" : "Show"}</span>
          </button>
          {exportOpen ? (
            <div className="border-t border-border p-phi-13">
              <ExportPanel
                ids={selectedIds}
                match={{
                  q: q || undefined,
                  filter: filterRaw ?? undefined,
                  archived: archived === "1" ? "1" : "0",
                  listId: listId || undefined,
                }}
                onExported={() => {
                  clearSelected();
                  void queryClient.invalidateQueries({ queryKey: ["leads"] });
                  void queryClient.invalidateQueries({ queryKey: ["exports"] });
                }}
              />
            </div>
          ) : null}
        </section>
      ) : null}

      <section className="rounded-control border border-border bg-surface-raised shadow-card">
        <button
          type="button"
          className="flex w-full items-center justify-between px-phi-13 py-phi-8 text-left"
          aria-expanded={quickAddOpen}
          onClick={() => setQuickAddOpen((current) => !current)}
        >
          <span className="text-body font-medium">Quick add</span>
          <span className="text-dense text-text-muted">{quickAddOpen ? "Hide" : "Show"}</span>
        </button>
        {quickAddOpen ? (
          <div className="flex flex-col gap-phi-8 border-t border-border p-phi-13">
            <p className="text-dense text-text-muted">
              Paste rows from Excel. Columns follow the sample order, starting with first name, last name, company, and email.
            </p>
            <textarea
              className="min-h-24 rounded-control border border-border bg-surface px-phi-13 py-phi-8 text-dense"
              value={paste}
              onChange={(event) => setPaste(event.target.value)}
              aria-label="Paste leads from Excel"
            />
            <div>
              <Button variant="secondary" onClick={() => void submitPaste()} disabled={!paste.trim()}>
                Add pasted rows
              </Button>
            </div>
          </div>
        ) : null}
      </section>

      <LeadDialog leadId={drawerId} onClose={() => setDrawerId(null)} />
    </div>
  );
}

function LeadCell({
  lead,
  columnId,
  pinned,
}: {
  lead: PublicLead;
  columnId: LeadColumnId;
  pinned: boolean;
}) {
  const pinClass = pinned ? "sticky left-10 bg-surface" : "";
  if (columnId === "status") {
    return (
      <div className={pinClass}>
        <Badge tone="neutral">{leadStatusLabels[lead.status]}</Badge>
      </div>
    );
  }
  return <p className={`truncate ${pinClass}`}>{cellValue(lead, columnId)}</p>;
}
