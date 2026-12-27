"use client";

import { useQueryClient } from "@tanstack/react-query";
import { UserRound } from "lucide-react";
import Link from "next/link";
import { signOut } from "next-auth/react";
import { useEffect, useId, useRef, useState } from "react";
import { useCurrentUser } from "@/components/auth/user-provider";

export function ProfileMenu() {
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        data-testid="profile-menu"
        aria-label="Profile menu"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((value) => !value)}
        className="grid size-10 place-items-center rounded-control text-text transition-colors duration-150 hover:bg-surface-hover"
      >
        <UserRound className="size-4" aria-hidden="true" />
      </button>
      {open ? (
        <div
          id={menuId}
          role="menu"
          className="absolute right-0 z-30 mt-phi-8 w-52 rounded-control border border-border bg-surface-raised p-phi-8 shadow-none"
        >
          <div className="border-b border-border px-phi-8 pb-phi-8">
            <p className="truncate text-dense font-medium">{user.name}</p>
            <p className="truncate text-[12px] text-text-muted">{user.email}</p>
          </div>
          <Link
            href="/profile"
            role="menuitem"
            className="mt-phi-4 block rounded-control px-phi-8 py-phi-8 text-dense hover:bg-surface-hover"
            onClick={() => setOpen(false)}
          >
            Edit profile
          </Link>
          <button
            type="button"
            role="menuitem"
            className="block w-full rounded-control px-phi-8 py-phi-8 text-left text-dense hover:bg-surface-hover"
            onClick={() => {
              setOpen(false);
              queryClient.clear();
              void signOut({ callbackUrl: "/login" });
            }}
          >
            Sign out
          </button>
        </div>
      ) : null}
    </div>
  );
}
