import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/shell/theme-toggle";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-surface text-text">
      <div className="flex items-center justify-between px-phi-13 py-phi-13 lg:px-phi-34">
        <Logo />
        <ThemeToggle />
      </div>
      <div className="mx-auto grid w-full max-w-6xl items-start gap-phi-21 px-phi-13 py-phi-21 lg:grid-cols-[minmax(0,61.8fr)_minmax(0,38.2fr)] lg:px-phi-34">
        {children}
      </div>
    </div>
  );
}
