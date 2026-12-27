import type { SelectHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

type SelectProps = SelectHTMLAttributes<HTMLSelectElement>;

export function Select({ className, ...props }: SelectProps) {
  return (
    <select
      className={cn(
        "h-10 w-full rounded-control border border-border bg-surface px-phi-13 text-body text-text transition-colors duration-150 hover:bg-surface-hover disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}
