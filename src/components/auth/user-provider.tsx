"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { AppUser } from "@/lib/auth/types";

const UserContext = createContext<AppUser | null>(null);

export function UserProvider({ user, children }: { user: AppUser; children: ReactNode }) {
  return <UserContext.Provider value={user}>{children}</UserContext.Provider>;
}

export function useCurrentUser(): AppUser {
  const user = useContext(UserContext);
  if (!user) {
    throw new Error("useCurrentUser must be used within UserProvider");
  }
  return user;
}
