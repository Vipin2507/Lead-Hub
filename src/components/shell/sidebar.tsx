"use client";

import * as Dialog from "@radix-ui/react-dialog";
import * as Tooltip from "@radix-ui/react-tooltip";
import { PanelLeft, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useCurrentUser } from "@/components/auth/user-provider";
import { Logo } from "@/components/brand/logo";
import { navForRole } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { useUiStore } from "@/stores/ui-store";

const storageKey = "leadhub-sidebar";

function NavLinks({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const user = useCurrentUser();

  return (
    <ul className="flex flex-col gap-phi-4">
      {navForRole(user.role).map((item) => {
        const active =
          item.available &&
          (pathname === item.href || (item.href === "/import" && pathname.startsWith("/import")));
        const Icon = item.icon;
        const content = (
          <>
            <Icon className="size-4 shrink-0" aria-hidden="true" />
            {collapsed ? null : (
              <span className="flex min-w-0 flex-1 items-center justify-between gap-phi-8">
                <span className="truncate">{item.label}</span>
                {item.available ? null : (
                  <span className="text-dense text-text-muted">P{item.phase}</span>
                )}
              </span>
            )}
          </>
        );

        const className = cn(
          "flex h-10 items-center gap-phi-8 rounded-control px-phi-8 text-dense transition-colors duration-150",
          collapsed && "justify-center px-0",
          active && "bg-action text-on-action",
          !active && item.available && "text-text hover:bg-surface-hover",
          !item.available && "cursor-not-allowed text-text-muted",
        );

        const link = item.available ? (
          <Link
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={className}
            onClick={(event) => {
              event.preventDefault();
              router.push(item.href);
              onNavigate?.();
            }}
          >
            {content}
          </Link>
        ) : (
          <button
            type="button"
            className={className}
            disabled
            title={`Arrives in phase ${item.phase}`}
          >
            {content}
          </button>
        );

        return (
          <li key={item.href}>
            {collapsed ? (
              <Tooltip.Root>
                <Tooltip.Trigger asChild>{link}</Tooltip.Trigger>
                <Tooltip.Portal>
                  <Tooltip.Content
                    side="right"
                    className="z-50 rounded-control border border-border bg-surface-raised px-phi-8 py-phi-4 text-dense text-text"
                  >
                    {item.available ? item.label : `${item.label} · phase ${item.phase}`}
                  </Tooltip.Content>
                </Tooltip.Portal>
              </Tooltip.Root>
            ) : (
              link
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function Sidebar() {
  const collapsed = useUiStore((state) => state.sidebarCollapsed);
  const setCollapsed = useUiStore((state) => state.setSidebarCollapsed);
  const toggle = useUiStore((state) => state.toggleSidebar);

  useEffect(() => {
    if (window.localStorage.getItem(storageKey) === "collapsed") {
      setCollapsed(true);
    }
  }, [setCollapsed]);

  function onToggle() {
    const next = !collapsed;
    window.localStorage.setItem(storageKey, next ? "collapsed" : "expanded");
    toggle();
  }

  return (
    <aside
      aria-label="Sidebar"
      className={cn(
        "hidden shrink-0 flex-col border-r border-border bg-surface lg:flex",
        collapsed ? "w-16" : "w-60",
      )}
    >
      <div className={cn("flex h-16 items-center", collapsed ? "justify-center" : "px-phi-13")}>
        <Logo collapsed={collapsed} />
      </div>
      <nav aria-label="Primary" className="flex-1 px-phi-8">
        <NavLinks collapsed={collapsed} />
      </nav>
      <div className="p-phi-8">
        <button
          type="button"
          onClick={onToggle}
          aria-pressed={collapsed}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="flex h-10 w-full items-center justify-center gap-phi-8 rounded-control text-dense text-text-muted transition-colors duration-150 hover:bg-surface-hover hover:text-text"
        >
          <PanelLeft className="size-4" aria-hidden="true" />
          {collapsed ? null : <span>Collapse</span>}
        </button>
      </div>
    </aside>
  );
}

export function MobileNav() {
  const open = useUiStore((state) => state.mobileNavOpen);
  const setOpen = useUiStore((state) => state.setMobileNavOpen);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-neutral-950/40 lg:hidden" />
        <Dialog.Content className="fixed inset-y-0 left-0 z-50 flex w-[min(280px,88vw)] flex-col bg-surface p-phi-13 outline-none lg:hidden">
          <div className="mb-phi-21 flex items-center justify-between">
            <Dialog.Title className="sr-only">Navigation</Dialog.Title>
            <Logo />
            <Dialog.Close
              className="grid size-10 place-items-center rounded-control text-text hover:bg-surface-hover"
              aria-label="Close navigation"
            >
              <X className="size-4" />
            </Dialog.Close>
          </div>
          <nav aria-label="Primary">
            <NavLinks collapsed={false} onNavigate={() => setOpen(false)} />
          </nav>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
