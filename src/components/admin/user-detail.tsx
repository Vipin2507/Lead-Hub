"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { ErrorState } from "@/components/states/status-states";
import { Skeleton } from "@/components/ui/skeleton";
import type { AnalyticsSummary } from "@/lib/analytics/service";
import type { PublicUser } from "@/lib/users";

type Activity = {
  id: string;
  action: string;
  actorName: string;
  createdAt: string;
  ip: string | null;
};

type DetailResponse = {
  data: { user: PublicUser; activity: Activity[] };
};

type SummaryResponse = { data: AnalyticsSummary };

async function fetchUser(id: string): Promise<DetailResponse> {
  const response = await fetch(`/api/admin/users/${id}`);
  const payload: unknown = await response.json();
  if (!response.ok) {
    throw new Error("Could not load this user.");
  }
  return payload as DetailResponse;
}

async function fetchSummary(id: string): Promise<SummaryResponse> {
  const today = new Date();
  const to = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const response = await fetch(
    `/api/analytics/summary?ownerId=${encodeURIComponent(id)}&from=2000-01-01&to=${to}`,
  );
  if (!response.ok) {
    throw new Error("Could not load this executive's metrics.");
  }
  return (await response.json()) as SummaryResponse;
}

async function patchUser(id: string, body: Record<string, unknown>): Promise<void> {
  const response = await fetch(`/api/admin/users/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      payload &&
      typeof payload === "object" &&
      "error" in payload &&
      payload.error &&
      typeof payload.error === "object" &&
      "message" in payload.error &&
      typeof payload.error.message === "string"
        ? payload.error.message
        : "The user could not be updated.";
    throw new Error(message);
  }
}

export function UserDetail({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["admin-user", userId], queryFn: () => fetchUser(userId) });
  const metrics = useQuery({
    queryKey: ["admin-user-metrics", userId],
    queryFn: () => fetchSummary(userId),
  });
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  const [name, setName] = useState<string | null>(null);
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: (body: Record<string, unknown>) => patchUser(userId, body),
    onSuccess: async () => {
      setConfirmDeactivate(false);
      setName(null);
      setTemporaryPassword("");
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ["admin-user", userId] });
      await queryClient.invalidateQueries({ queryKey: ["admin-users"] });
    },
    onError: (error: Error) => setActionError(error.message),
  });

  if (query.isLoading) {
    return <Skeleton className="h-40 w-full" />;
  }
  if (query.isError || !query.data) {
    return <ErrorState />;
  }

  const { user, activity } = query.data.data;
  const editedName = name ?? user.name;

  return (
    <div className="grid items-start gap-phi-21 lg:grid-cols-[minmax(0,61.8fr)_minmax(0,38.2fr)]">
      <section className="flex flex-col gap-phi-13">
        <header className="flex flex-col gap-phi-8">
          <p className="text-dense font-medium text-link">Admin</p>
          <h1 className="text-heading font-medium tracking-tight">{user.name}</h1>
          <p className="text-text-muted">{user.email}</p>
        </header>
        <Card>
          <CardHeader>
            <CardTitle>Lead metrics</CardTitle>
          </CardHeader>
          <CardBody>
            {metrics.isLoading ? <Skeleton className="h-20 w-full" /> : null}
            {metrics.isError ? <p className="text-text-muted">Metrics could not be loaded.</p> : null}
            {metrics.data ? (
              <div className="grid gap-phi-8 sm:grid-cols-3">
                <p>Total: {metrics.data.data.kpis.total.toLocaleString()}</p>
                <p>Unused: {metrics.data.data.kpis.unused.toLocaleString()}</p>
                <p>Contacted: {metrics.data.data.kpis.contacted.toLocaleString()}</p>
                <p>Replied: {metrics.data.data.kpis.replied.toLocaleString()}</p>
                <p>Reply rate: {(metrics.data.data.kpis.replyRate * 100).toFixed(1)}%</p>
                <p>Bounce rate: {(metrics.data.data.kpis.bounceRate * 100).toFixed(1)}%</p>
              </div>
            ) : null}
          </CardBody>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Activity</CardTitle>
          </CardHeader>
          <CardBody>
            {activity.length === 0 ? (
              <p className="text-text-muted">No activity recorded for this account yet.</p>
            ) : (
              <ul className="flex flex-col gap-phi-8">
                {activity.map((item) => (
                  <li key={item.id} className="border-b border-border pb-phi-8 text-dense">
                    <p className="font-medium">{item.action.replaceAll("_", " ")}</p>
                    <p className="text-text-muted">
                      {item.actorName} · {new Date(item.createdAt).toLocaleString()}
                      {item.ip ? ` · ${item.ip}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </section>
      <Card>
        <CardHeader>
          <CardTitle>Account</CardTitle>
        </CardHeader>
        <CardBody className="flex flex-col gap-phi-13">
          <div className="flex flex-wrap gap-phi-8">
            <Badge tone="neutral">{user.role === "ADMIN" ? "Admin" : "Executive"}</Badge>
            <Badge tone={user.isActive ? "success" : "neutral"}>
              {user.isActive ? "Active" : "Deactivated"}
            </Badge>
            {user.mustChangePassword ? <Badge tone="warning">Must change password</Badge> : null}
          </div>
          <p className="text-dense text-text-muted">
            Last sign-in: {user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString() : "Never"}
          </p>
          <div className="flex flex-col gap-phi-8">
            <label className="text-dense font-medium" htmlFor="user-name">
              Name
            </label>
            <Input id="user-name" value={editedName} onChange={(event) => setName(event.target.value)} />
            <Button
              variant="secondary"
              disabled={editedName.trim().length === 0 || editedName.trim() === user.name || mutation.isPending}
              onClick={() => mutation.mutate({ name: editedName.trim() })}
            >
              Save name
            </Button>
          </div>
          <div className="flex flex-col gap-phi-8">
            <label className="text-dense font-medium" htmlFor="role">
              Role
            </label>
            <select
              id="role"
              className="h-10 rounded-control border border-border bg-surface px-phi-13"
              value={user.role}
              onChange={(event) => mutation.mutate({ role: event.target.value })}
            >
              <option value="EXECUTIVE">Executive</option>
              <option value="ADMIN">Admin</option>
            </select>
          </div>
          <div className="flex flex-col gap-phi-8">
            <label className="text-dense font-medium" htmlFor="temporaryPassword">
              New temporary password
            </label>
            <PasswordInput
              id="temporaryPassword"
              autoComplete="new-password"
              value={temporaryPassword}
              onChange={(event) => setTemporaryPassword(event.target.value)}
            />
            <Button
              variant="secondary"
              disabled={temporaryPassword.length < 12 || mutation.isPending}
              onClick={() => mutation.mutate({ temporaryPassword })}
            >
              Reset password
            </Button>
          </div>
          {user.isActive ? (
            confirmDeactivate ? (
              <div className="flex flex-col gap-phi-8 rounded-control border border-border p-phi-13">
                <p className="text-dense">Deactivate this account and end its sessions?</p>
                <div className="flex gap-phi-8">
                  <Button
                    variant="destructive"
                    disabled={mutation.isPending}
                    onClick={() => mutation.mutate({ isActive: false })}
                  >
                    Deactivate
                  </Button>
                  <Button variant="ghost" onClick={() => setConfirmDeactivate(false)}>
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <Button variant="destructive" onClick={() => setConfirmDeactivate(true)}>
                Deactivate
              </Button>
            )
          ) : (
            <Button variant="secondary" onClick={() => mutation.mutate({ isActive: true })}>
              Reactivate
            </Button>
          )}
          {actionError ? (
            <p role="alert" className="text-dense text-error-fg">
              {actionError}
            </p>
          ) : null}
        </CardBody>
      </Card>
    </div>
  );
}
