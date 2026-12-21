"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Menu, Search } from "lucide-react";
import { signOut } from "next-auth/react";
import { Suspense } from "react";
import { useCurrentUser } from "@/components/auth/user-provider";
import { Breadcrumbs } from "@/components/shell/breadcrumbs";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { Button } from "@/components/ui/button";
import { useUiStore } from "@/stores/ui-store";

export function Topbar() {
  const setMobileNavOpen = useUiStore((state) => state.setMobileNavOpen);
  const setCommandOpen = useUiStore((state) => state.setCommandOpen);
  const user = useCurrentUser();
  const queryClient = useQueryClient();

  return (
    <header className="flex h-16 min-w-0 items-center gap-phi-8 border-b border-border px-phi-13 sm:gap-phi-13 lg:px-phi-21">
      <button
        type="button"
        data-testid="open-nav"
        className="grid size-10 place-items-center rounded-control text-text hover:bg-surface-hover lg:hidden"
        aria-label="Open navigation"
        onClick={() => setMobileNavOpen(true)}
      >
        <Menu className="size-4" />
      </button>
      <div className="hidden min-w-0 sm:block">
        <Suspense fallback={<div className="h-4 w-24 rounded-control bg-neutral-200 dark:bg-neutral-800" />}>
          <Breadcrumbs />
        </Suspense>
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-phi-8">
        <button
          type="button"
          data-testid="open-command"
          onClick={() => setCommandOpen(true)}
          className="hidden h-10 items-center gap-phi-8 rounded-control border border-border px-phi-13 text-dense text-text-muted transition-colors duration-150 hover:bg-surface-hover sm:inline-flex"
        >
          <Search className="size-4" aria-hidden="true" />
          Search
          <kbd className="rounded-control border border-border px-phi-4 text-dense">Ctrl/Cmd K</kbd>
        </button>
        <button
          type="button"
          className="grid size-10 place-items-center rounded-control text-text hover:bg-surface-hover sm:hidden"
          aria-label="Open command palette"
          onClick={() => setCommandOpen(true)}
        >
          <Search className="size-4" />
        </button>
        <ThemeToggle />
        <span className="hidden max-w-40 truncate text-dense text-text-muted md:inline">{user.name}</span>
        <Button
          variant="ghost"
          size="sm"
          className="whitespace-nowrap"
          onClick={() => {
            queryClient.clear();
            void signOut({ callbackUrl: "/login" });
          }}
        >
          Sign out
        </Button>
      </div>
    </header>
  );
}
