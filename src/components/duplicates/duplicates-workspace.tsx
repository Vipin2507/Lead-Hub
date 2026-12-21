"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useCurrentUser } from "@/components/auth/user-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, ErrorState } from "@/components/states/status-states";
import { Skeleton } from "@/components/ui/skeleton";
import { mergeFields, type DuplicateKind, type MergeField } from "@/lib/duplicates/pair";
import { readApiError } from "@/lib/leads/client";
import type { PublicLead } from "@/lib/leads/service";

type HiddenLead = { hidden: true; message: string };
type DuplicateSide = PublicLead | HiddenLead;

type DuplicatePair = {
  key: string;
  kind: DuplicateKind;
  mergeable: boolean;
  dismissable: boolean;
  left: DuplicateSide;
  right: DuplicateSide;
};

type MergeHistoryItem = {
  id: string;
  createdAt: string;
  mergedByName: string;
  survivingLeadId: string;
  survivingEmail: string;
  mergedLeadId: string;
  mergedEmail: string;
};

type DuplicatesResponse = {
  data: DuplicatePair[];
  meta: { total: number; page: number; pageSize: number; history: MergeHistoryItem[] };
};

const fieldLabels: Record<MergeField, string> = {
  firstName: "First name",
  lastName: "Last name",
  companyName: "Company",
  email: "Email",
  industry: "Industry",
  website: "Website",
  employeeCountRaw: "Employees",
  gapsFindings: "Gaps and findings",
  poc: "POC",
  designation: "Designation",
  pocLinkedin: "POC LinkedIn",
  companyLinkedin: "Company LinkedIn",
  possibleSolutions: "Possible solutions",
  templateSrNo: "Template",
  status: "Status",
  ownerId: "Owner",
};

const kindLabels: Record<DuplicateKind, string> = {
  exact: "Exact",
  probable: "Probable",
  possible: "Possible",
  "same-company": "Same company",
};

function isHidden(side: DuplicateSide): side is HiddenLead {
  return "hidden" in side;
}

function fieldValue(lead: PublicLead, field: MergeField): string {
  const value = lead[field];
  return value ?? "";
}

async function fetchDuplicates(kind: string): Promise<DuplicatesResponse> {
  const params = new URLSearchParams({ page: "1", pageSize: "20" });
  if (kind) {
    params.set("kind", kind);
  }
  const response = await fetch(`/api/duplicates?${params.toString()}`);
  if (!response.ok) {
    throw new Error(await readApiError(response));
  }
  return (await response.json()) as DuplicatesResponse;
}

export function DuplicatesWorkspace() {
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  const [kind, setKind] = useState("");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [survivingId, setSurvivingId] = useState<string | null>(null);
  const [choices, setChoices] = useState<Partial<Record<MergeField, string>>>({});
  const query = useQuery({ queryKey: ["duplicates", kind], queryFn: () => fetchDuplicates(kind) });

  const selected = query.data?.data.find((pair) => pair.key === selectedKey) ?? query.data?.data[0] ?? null;
  const left = selected && !isHidden(selected.left) ? selected.left : null;
  const right = selected && !isHidden(selected.right) ? selected.right : null;

  const surviving = survivingId === right?.id ? right : left;
  const merged = surviving?.id === left?.id ? right : left;

  const merge = useMutation({
    mutationFn: async () => {
      if (!selected || !surviving || !merged) {
        throw new Error("Choose a mergeable pair.");
      }
      const fields: Partial<Record<MergeField, string | null>> = {};
      for (const field of mergeFields) {
        if (field === "ownerId" && user.role !== "ADMIN") {
          continue;
        }
        fields[field] = (choices[field] ?? fieldValue(surviving, field)) || null;
      }
      const response = await fetch("/api/duplicates/merge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          survivingLeadId: surviving.id,
          mergedLeadId: merged.id,
          fields,
        }),
      });
      if (!response.ok) {
        throw new Error(await readApiError(response));
      }
    },
    onSuccess: async () => {
      toast.success("Leads merged.");
      setSelectedKey(null);
      setChoices({});
      await queryClient.invalidateQueries({ queryKey: ["duplicates"] });
      await queryClient.invalidateQueries({ queryKey: ["leads"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const dismiss = useMutation({
    mutationFn: async () => {
      if (!left || !right) {
        throw new Error("Choose a pair you can review.");
      }
      const response = await fetch("/api/duplicates/dismiss", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leftId: left.id, rightId: right.id }),
      });
      if (!response.ok) {
        throw new Error(await readApiError(response));
      }
    },
    onSuccess: async () => {
      toast.success("Marked as not a duplicate.");
      setSelectedKey(null);
      await queryClient.invalidateQueries({ queryKey: ["duplicates"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const history = query.data?.meta.history ?? [];
  const visibleFields = useMemo(
    () => mergeFields.filter((field) => field !== "ownerId" || user.role === "ADMIN"),
    [user.role],
  );

  if (query.isLoading) {
    return <Skeleton className="h-64 w-full" />;
  }
  if (query.isError) {
    return <ErrorState action={<Button onClick={() => void query.refetch()}>Try again</Button>} />;
  }

  return (
    <div className="grid items-start gap-phi-21 xl:grid-cols-[minmax(0,38.2fr)_minmax(0,61.8fr)]">
      <div className="flex flex-col gap-phi-13">
        <div className="flex flex-wrap gap-phi-8">
          {["", "exact", "probable", "possible", "same-company"].map((value) => (
            <Button key={value || "all"} variant={kind === value ? "primary" : "secondary"} onClick={() => setKind(value)}>
              {value ? kindLabels[value as DuplicateKind] : "All"}
            </Button>
          ))}
        </div>
        {query.data?.data.length === 0 ? (
          <EmptyState title="No duplicates to review" description="New matches appear here after leads are added or imported." />
        ) : (
          <ul className="flex flex-col gap-phi-8">
            {query.data?.data.map((pair) => {
              const title = !isHidden(pair.left)
                ? pair.left.companyName
                : !isHidden(pair.right)
                  ? pair.right.companyName
                  : "Hidden pair";
              const detail = [pair.left, pair.right]
                .map((side) => (isHidden(side) ? side.message : side.email))
                .join(" · ");
              return (
                <li key={pair.key}>
                  <button
                    type="button"
                    className="w-full rounded-control border border-border bg-surface-raised p-phi-13 text-left hover:bg-surface-hover"
                    onClick={() => {
                      setSelectedKey(pair.key);
                      setSurvivingId(!isHidden(pair.left) ? pair.left.id : null);
                      setChoices({});
                    }}
                  >
                    <div className="flex items-center justify-between gap-phi-8">
                      <span className="font-medium">{title}</span>
                      <Badge>{kindLabels[pair.kind]}</Badge>
                    </div>
                    <p className="mt-phi-4 text-dense text-text-muted">{detail}</p>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <Card>
          <CardHeader>
            <CardTitle>Merge history</CardTitle>
          </CardHeader>
          <CardBody className="flex flex-col gap-phi-8 text-dense">
            {history.length === 0 ? <p className="text-text-muted">No merges yet.</p> : null}
            {history.map((item) => (
              <p key={item.id}>
                {item.mergedByName} merged {item.mergedEmail} into{" "}
                <Link href={`/leads/${item.survivingLeadId}`} className="text-link hover:underline">
                  {item.survivingEmail}
                </Link>
              </p>
            ))}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Compare and merge</CardTitle>
        </CardHeader>
        <CardBody className="flex flex-col gap-phi-13">
          {!selected ? <p className="text-text-muted">Select a pair to compare.</p> : null}
          {selected && (!left || !right) ? (
            <div className="flex flex-col gap-phi-8">
              <p>{isHidden(selected.left) ? selected.left.message : selected.right && isHidden(selected.right) ? selected.right.message : ""}</p>
              <p className="text-text-muted">You can see that this lead already exists. An admin can review a cross-owner merge.</p>
            </div>
          ) : null}
          {selected && left && right ? (
            <>
              <div className="flex flex-wrap gap-phi-8">
                <Button variant={surviving?.id === left.id ? "primary" : "secondary"} onClick={() => setSurvivingId(left.id)}>
                  Keep {left.email}
                </Button>
                <Button variant={surviving?.id === right.id ? "primary" : "secondary"} onClick={() => setSurvivingId(right.id)}>
                  Keep {right.email}
                </Button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-dense">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="py-phi-8 pr-phi-8">Field</th>
                      <th className="py-phi-8 pr-phi-8">
                        <Link href={`/leads/${left.id}`} className="text-link hover:underline">
                          {left.email}
                        </Link>
                      </th>
                      <th className="py-phi-8">
                        <Link href={`/leads/${right.id}`} className="text-link hover:underline">
                          {right.email}
                        </Link>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleFields.map((field) => (
                      <tr key={field} className="border-b border-border align-top">
                        <td className="py-phi-8 pr-phi-8 font-medium">{fieldLabels[field]}</td>
                        {[left, right].map((lead) => {
                          const value = field === "ownerId" ? lead.ownerName : fieldValue(lead, field);
                          const chosen = (choices[field] ?? (surviving ? fieldValue(surviving, field) : "")) === fieldValue(lead, field);
                          return (
                            <td key={lead.id} className="py-phi-8 pr-phi-8">
                              {selected.mergeable ? (
                                <label className="flex items-start gap-phi-8">
                                  <input
                                    type="radio"
                                    name={field}
                                    checked={chosen}
                                    onChange={() => setChoices((current) => ({ ...current, [field]: fieldValue(lead, field) }))}
                                  />
                                  <span>{value || "Empty"}</span>
                                </label>
                              ) : (
                                <span>{value || "Empty"}</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap gap-phi-8">
                {selected.mergeable ? (
                  <Button onClick={() => merge.mutate()} disabled={merge.isPending}>
                    Merge into surviving lead
                  </Button>
                ) : (
                  <p className="text-text-muted">Same company is information only. These leads stay separate.</p>
                )}
                {selected.dismissable ? (
                  <Button variant="secondary" onClick={() => dismiss.mutate()} disabled={dismiss.isPending}>
                    Not a duplicate
                  </Button>
                ) : null}
              </div>
            </>
          ) : null}
        </CardBody>
      </Card>
    </div>
  );
}
