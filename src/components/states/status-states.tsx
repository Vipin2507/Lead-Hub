import { AlertTriangle, Lock, SearchX, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

type StatePanelProps = {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
};

function StatePanel({ icon: Icon, title, description, action }: StatePanelProps) {
  return (
    <div className="flex flex-col items-start gap-phi-13 rounded-control border border-border bg-surface-raised p-phi-21">
      <Icon className="size-5 text-text" aria-hidden="true" />
      <div className="flex flex-col gap-phi-8">
        <h3 className="text-body font-medium">{title}</h3>
        <p className="max-w-md text-body text-text-muted">{description}</p>
      </div>
      {action}
    </div>
  );
}

export function EmptyState({
  action,
  title = "Nothing here yet",
  description = "This view has no records.",
}: {
  action?: ReactNode;
  title?: string;
  description?: string;
}) {
  return <StatePanel icon={SearchX} title={title} description={description} action={action} />;
}

export function ErrorState({ action }: { action?: ReactNode }) {
  return (
    <StatePanel
      icon={AlertTriangle}
      title="Something went wrong"
      description="The screen could not load. Try again. If it keeps failing, the detail will land in the audit log."
      action={action}
    />
  );
}

export function NoPermissionState() {
  return (
    <StatePanel
      icon={Lock}
      title="You do not have access"
      description="This action is limited by role. Executives see their own work. Admins see the team."
    />
  );
}
