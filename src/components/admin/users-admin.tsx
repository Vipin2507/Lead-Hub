"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { EmptyState, ErrorState } from "@/components/states/status-states";
import { Skeleton } from "@/components/ui/skeleton";
import { createUserSchema, type CreateUserInput } from "@/lib/schemas/auth";
import type { PublicUser } from "@/lib/users";

type UsersResponse = { data: PublicUser[]; meta: { total: number } };

async function fetchUsers(): Promise<UsersResponse> {
  const response = await fetch("/api/admin/users");
  const payload: unknown = await response.json();
  if (!response.ok) {
    throw new Error("Could not load users.");
  }
  return payload as UsersResponse;
}

async function createUserRequest(input: CreateUserInput): Promise<PublicUser> {
  const response = await fetch("/api/admin/users", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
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
        : "The user could not be created.";
    throw new Error(message);
  }
  if (!payload || typeof payload !== "object" || !("data" in payload)) {
    throw new Error("The user could not be created.");
  }
  return payload.data as PublicUser;
}

export function UsersAdmin() {
  const queryClient = useQueryClient();
  const usersQuery = useQuery({ queryKey: ["admin-users"], queryFn: fetchUsers });
  const [created, setCreated] = useState<PublicUser | null>(null);
  const form = useForm<CreateUserInput>({
    resolver: zodResolver(createUserSchema),
    defaultValues: { name: "", email: "", role: "EXECUTIVE", temporaryPassword: "" },
  });
  const mutation = useMutation({
    mutationFn: createUserRequest,
    onSuccess: async (user) => {
      setCreated(user);
      form.reset({ name: "", email: "", role: "EXECUTIVE", temporaryPassword: "" });
      await queryClient.invalidateQueries({ queryKey: ["admin-users"] });
    },
  });

  return (
    <div className="flex flex-col gap-phi-21">
      <header className="flex flex-col gap-phi-8">
        <p className="text-dense font-medium text-link">Admin</p>
        <h1 className="text-heading font-medium tracking-tight">Team</h1>
        <p className="max-w-2xl text-text-muted">
          Create accounts with a temporary password. There is no public signup.
        </p>
        <div className="flex flex-wrap gap-phi-8">
          <Button asChild variant="secondary">
            <Link href="/profile">Edit profile</Link>
          </Button>
          <Button asChild variant="secondary">
            <Link href="/admin/templates">Templates</Link>
          </Button>
          <Button asChild variant="secondary">
            <Link href="/admin/suppression">Suppression</Link>
          </Button>
          <Button asChild variant="secondary">
            <Link href="/admin/settings">Settings</Link>
          </Button>
        </div>
      </header>

      <div className="grid items-start gap-phi-21 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <section className="min-w-0">
          {usersQuery.isLoading ? (
            <div className="flex flex-col gap-phi-8">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : null}
          {usersQuery.isError ? <ErrorState /> : null}
          {usersQuery.data && usersQuery.data.data.length === 0 ? <EmptyState /> : null}
          {usersQuery.data && usersQuery.data.data.length > 0 ? (
            <div className="overflow-x-auto rounded-control border border-border">
              <table className="w-full text-left text-dense">
                <thead className="bg-surface-raised text-text-muted">
                  <tr>
                    <th className="px-phi-13 py-phi-8 font-medium">Name</th>
                    <th className="px-phi-13 py-phi-8 font-medium">Email</th>
                    <th className="px-phi-13 py-phi-8 font-medium">Role</th>
                    <th className="px-phi-13 py-phi-8 font-medium">Status</th>
                    <th className="px-phi-13 py-phi-8 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {usersQuery.data.data.map((user) => (
                    <tr key={user.id} className="border-t border-border">
                      <td className="px-phi-13 py-phi-8">
                        <Link href={`/admin/users/${user.id}`} className="text-link hover:underline">
                          {user.name}
                        </Link>
                      </td>
                      <td className="break-all px-phi-13 py-phi-8">{user.email}</td>
                      <td className="px-phi-13 py-phi-8">{user.role === "ADMIN" ? "Admin" : "Executive"}</td>
                      <td className="px-phi-13 py-phi-8">
                        <Badge tone={user.isActive ? "success" : "neutral"}>
                          {user.isActive ? "Active" : "Deactivated"}
                        </Badge>
                      </td>
                      <td className="px-phi-13 py-phi-8">
                        <Button asChild variant="secondary" size="sm">
                          <Link href={`/admin/users/${user.id}`}>Edit</Link>
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </section>

        <Card>
          <CardHeader>
            <CardTitle>Create user</CardTitle>
          </CardHeader>
          <CardBody>
            <form
              className="flex flex-col gap-phi-13"
              onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
              noValidate
            >
              <Field label="Name" htmlFor="create-user-name" error={form.formState.errors.name?.message}>
                <Input id="create-user-name" {...form.register("name")} />
              </Field>
              <Field label="Email" htmlFor="create-user-email" error={form.formState.errors.email?.message}>
                <Input id="create-user-email" type="email" {...form.register("email")} />
              </Field>
              <Field label="Role" htmlFor="create-user-role" error={form.formState.errors.role?.message}>
                <select
                  id="create-user-role"
                  className="h-10 w-full rounded-control border border-border bg-surface px-phi-13 text-body text-text"
                  {...form.register("role")}
                >
                  <option value="EXECUTIVE">Executive</option>
                  <option value="ADMIN">Admin</option>
                </select>
              </Field>
              <Field
                label="Temporary password"
                htmlFor="create-user-password"
                error={form.formState.errors.temporaryPassword?.message}
              >
                <PasswordInput
                  id="create-user-password"
                  autoComplete="new-password"
                  {...form.register("temporaryPassword")}
                />
              </Field>
              {mutation.isError ? (
                <p role="alert" className="text-dense text-error-fg">
                  {mutation.error.message}
                </p>
              ) : null}
              {created ? (
                <p className="text-dense text-text-muted">
                  {created.name} must change the temporary password at first sign-in.
                </p>
              ) : null}
              <Button type="submit" disabled={mutation.isPending}>
                {mutation.isPending ? "Creating" : "Create user"}
              </Button>
            </form>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function Field({
  label,
  htmlFor,
  error,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-phi-8 text-dense font-medium">
      <label htmlFor={htmlFor}>{label}</label>
      {children}
      {error ? <span className="font-normal text-error-fg">{error}</span> : null}
    </div>
  );
}
