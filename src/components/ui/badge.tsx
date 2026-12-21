import { cva, type VariantProps } from "class-variance-authority";
import { AlertTriangle, Check, Circle, X } from "lucide-react";
import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-phi-4 rounded-full px-phi-8 py-phi-4 text-dense font-medium",
  {
    variants: {
      tone: {
        neutral: "bg-neutral-100 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-100",
        success: "bg-success-bg text-success-fg",
        warning: "bg-warning-bg text-warning-fg",
        error: "bg-error-bg text-error-fg",
      },
    },
    defaultVariants: {
      tone: "neutral",
    },
  },
);

type BadgeProps = HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>;

export function Badge({ className, tone = "neutral", children, ...props }: BadgeProps) {
  const Icon = tone === "success" ? Check : tone === "warning" ? AlertTriangle : tone === "error" ? X : Circle;
  return (
    <span className={cn(badgeVariants({ tone }), className)} {...props}>
      <Icon className="size-3" aria-hidden="true" />
      {children}
    </span>
  );
}
