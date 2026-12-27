"use client";

import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "cmdk";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useCurrentUser } from "@/components/auth/user-provider";
import { navForRole } from "@/lib/navigation";
import { useUiStore } from "@/stores/ui-store";

export function CommandPalette() {
  const router = useRouter();
  const open = useUiStore((state) => state.commandOpen);
  const setOpen = useUiStore((state) => state.setCommandOpen);
  const user = useCurrentUser();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(!useUiStore.getState().commandOpen);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [setOpen]);

  return (
    <CommandDialog
      open={open}
      onOpenChange={setOpen}
      label="Command palette"
      contentClassName="fixed left-1/2 top-[18%] z-50 w-[min(560px,calc(100vw-26px))] -translate-x-1/2 overflow-hidden rounded-control border border-border bg-surface-raised text-text shadow-none"
      overlayClassName="fixed inset-0 z-40 bg-neutral-950/40"
    >
      <CommandInput
        placeholder="Jump to a screen"
        className="h-12 border-b border-border bg-transparent px-phi-13 text-body placeholder:text-text-muted"
      />
      <CommandList className="max-h-80 overflow-y-auto p-phi-8">
        <CommandEmpty className="px-phi-13 py-phi-21 text-dense text-text-muted">
          No matching screen.
        </CommandEmpty>
        <CommandGroup heading="Screens" className="text-dense text-text-muted">
          <CommandItem
            value="Edit profile"
            onSelect={() => {
              router.push("/profile");
              setOpen(false);
            }}
            className="flex cursor-pointer items-center justify-between rounded-control px-phi-13 py-phi-8 text-body text-text aria-selected:bg-surface-hover"
          >
            <span>Edit profile</span>
            <span className="text-dense text-text-muted">Open</span>
          </CommandItem>
          {navForRole(user.role).map((item) => (
            <CommandItem
              key={item.href}
              value={`${item.label} phase ${item.phase}`}
              disabled={!item.available}
              onSelect={() => {
                if (!item.available) {
                  return;
                }
                router.push(item.href);
                setOpen(false);
              }}
              className="flex cursor-pointer items-center justify-between rounded-control px-phi-13 py-phi-8 text-body text-text aria-selected:bg-surface-hover data-[disabled=true]:cursor-not-allowed data-[disabled=true]:text-text-muted"
            >
              <span>{item.label}</span>
              <span className="text-dense text-text-muted">
                {item.available ? "Open" : `Phase ${item.phase}`}
              </span>
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
