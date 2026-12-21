import type { InputHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

type InputProps = InputHTMLAttributes<HTMLInputElement>;

export function Input({ className, ...props }: InputProps) {
  return (
    <input
      className={cn(
        "h-10 w-full rounded-control border border-border bg-surface px-phi-13 text-body text-text placeholder:text-text-muted transition-colors duration-150 disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}
