"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Ban,
  CheckCircle2,
  CircleAlert,
  MailWarning,
  X,
} from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { EmptyState, ErrorState, NoPermissionState } from "@/components/states/status-states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { fieldSampleSchema, type FieldSampleValues } from "@/lib/schemas/field-sample";

export function ControlGallery() {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [sampleDate, setSampleDate] = useState("2026-12-27");
  const form = useForm<FieldSampleValues>({
    resolver: zodResolver(fieldSampleSchema),
    defaultValues: { email: "" },
  });

  return (
    <div className="flex flex-col gap-phi-34">
      <section className="flex flex-col gap-phi-13">
        <h2 className="text-subheading font-medium">Buttons</h2>
        <p className="max-w-2xl text-text-muted">
          Primary buttons use lime with near-black text. Hover steps to primary-600 and
          pressed to primary-700. White text never sits on lime.
        </p>
        <div className="flex flex-wrap gap-phi-13">
          <Button data-testid="primary-button">Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="destructive" onClick={() => setConfirmOpen(true)}>
            Archive
          </Button>
          <Button disabled>Disabled</Button>
        </div>
      </section>

      <section className="flex flex-col gap-phi-13">
        <h2 className="text-subheading font-medium">Field</h2>
        <form
          className="flex max-w-md flex-col gap-phi-13"
          onSubmit={form.handleSubmit((values) => {
            toast.success(`Accepted ${values.email}`, {
              action: {
                label: "Undo",
                onClick: () => toast("Sample cleared"),
              },
            });
            form.reset();
          })}
          noValidate
        >
          <label className="flex flex-col gap-phi-8 text-dense" htmlFor="sample-email">
            Email sample
            <Input
              id="sample-email"
              type="email"
              autoComplete="off"
              placeholder="name@company.com"
              aria-invalid={form.formState.errors.email ? true : undefined}
              aria-describedby={form.formState.errors.email ? "sample-email-error" : undefined}
              {...form.register("email")}
            />
          </label>
          {form.formState.errors.email ? (
            <p id="sample-email-error" className="text-dense text-error-fg">
              {form.formState.errors.email.message}
            </p>
          ) : (
            <p className="text-dense text-text-muted">
              Shared Zod schema. This is a control sample, not a lead.
            </p>
          )}
          <div>
            <Button type="submit">Check field</Button>
          </div>
        </form>
      </section>

      <section className="flex flex-col gap-phi-13">
        <h2 className="text-subheading font-medium">Date</h2>
        <p className="max-w-2xl text-text-muted">
          Calendar picker uses lime for the selected day and Confirm. Adjacent-month days stay muted.
        </p>
        <div className="max-w-xs">
          <DatePicker value={sampleDate} onChange={setSampleDate} aria-label="Sample date" />
        </div>
      </section>

      <section className="flex flex-col gap-phi-13">
        <h2 className="text-subheading font-medium">Status</h2>
        <div className="flex flex-wrap gap-phi-8">
          <Badge>
            <CircleAlert className="size-3" aria-hidden="true" />
            New
          </Badge>
          <Badge tone="success">
            <CheckCircle2 className="size-3" aria-hidden="true" />
            Interested
          </Badge>
          <Badge tone="warning">
            <MailWarning className="size-3" aria-hidden="true" />
            Exported
          </Badge>
          <Badge tone="error">
            <Ban className="size-3" aria-hidden="true" />
            Bounced
          </Badge>
        </div>
      </section>

      <section className="grid gap-phi-13 lg:grid-cols-3">
        <EmptyState />
        <ErrorState action={<Button variant="secondary">Retry</Button>} />
        <NoPermissionState />
      </section>

      <section className="flex flex-col gap-phi-13">
        <h2 className="text-subheading font-medium">Loading</h2>
        <div className="flex flex-col gap-phi-8">
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-4 w-full max-w-md" />
          <Skeleton className="h-24 w-full max-w-md" />
        </div>
      </section>

      <Dialog.Root open={confirmOpen} onOpenChange={setConfirmOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-neutral-950/40" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[min(420px,calc(100vw-26px))] -translate-x-1/2 -translate-y-1/2 rounded-control border border-border bg-surface-raised p-phi-21">
            <Dialog.Title className="text-subheading font-medium">Archive this sample?</Dialog.Title>
            <Dialog.Description className="mt-phi-8 text-text-muted">
              Destructive actions ask first. This dialog does not change any records.
            </Dialog.Description>
            <div className="mt-phi-21 flex justify-end gap-phi-8">
              <Dialog.Close asChild>
                <Button variant="secondary">Cancel</Button>
              </Dialog.Close>
              <Button
                variant="destructive"
                onClick={() => {
                  setConfirmOpen(false);
                  toast("Sample archived", {
                    action: {
                      label: "Undo",
                      onClick: () => toast("Undo restored the sample"),
                    },
                  });
                }}
              >
                Archive
              </Button>
            </div>
            <Dialog.Close
              className="absolute right-phi-13 top-phi-13 grid size-8 place-items-center rounded-control text-text-muted hover:bg-surface-hover"
              aria-label="Close"
            >
              <X className="size-4" />
            </Dialog.Close>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
