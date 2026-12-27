"use client";

import { Menu } from "lucide-react";
import type { ReactNode } from "react";
import { Toaster } from "sonner";
import { useTheme } from "next-themes";
import { Skeleton } from "@/components/ui/skeleton";
import { CommandPalette } from "@/components/shell/command-palette";
import { MobileNav, Sidebar } from "@/components/shell/sidebar";
import { PageEnter } from "@/components/shell/page-enter";
import { Topbar } from "@/components/shell/topbar";

export function AppShell({ children }: { children: ReactNode }) {
  const { resolvedTheme } = useTheme();

  return (
    <div className="flex min-h-dvh bg-surface text-text">
      <a
        href="#main"
        className="absolute left-phi-13 top-phi-13 z-50 -translate-y-24 rounded-control bg-action px-phi-13 py-phi-8 text-on-action focus:translate-y-0"
      >
        Skip to content
      </a>
      <Sidebar />
      <MobileNav />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <main id="main" className="flex-1 px-phi-13 py-phi-21 lg:px-phi-34">
          <PageEnter>{children}</PageEnter>
        </main>
      </div>
      <CommandPalette />
      <Toaster
        theme={resolvedTheme === "dark" ? "dark" : "light"}
        position="bottom-right"
        toastOptions={{
          style: {
            background: "var(--surface-raised)",
            color: "var(--text)",
            border: "1px solid var(--border)",
            borderRadius: "8px",
          },
        }}
      />
    </div>
  );
}

export function ShellFallback() {
  return (
    <div className="flex min-h-dvh bg-surface">
      <div className="hidden w-16 border-r border-border p-phi-13 lg:block">
        <Skeleton className="mx-auto h-8 w-8" />
      </div>
      <div className="flex flex-1 flex-col">
        <div className="flex h-16 items-center border-b border-border px-phi-13">
          <Menu className="size-4 text-text-muted lg:hidden" aria-hidden="true" />
          <Skeleton className="ml-phi-13 h-4 w-28" />
        </div>
        <div className="p-phi-21">
          <Skeleton className="h-10 w-64" />
        </div>
      </div>
    </div>
  );
}
