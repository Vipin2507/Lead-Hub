import { Suspense, type ReactNode } from "react";
import { UserProvider } from "@/components/auth/user-provider";
import { AppShell, ShellFallback } from "@/components/shell/app-shell";
import { requireUser } from "@/lib/auth/current-user";

async function SignedInShell({ children }: { children: ReactNode }) {
  const user = await requireUser();
  return (
    <UserProvider user={user}>
      <AppShell>{children}</AppShell>
    </UserProvider>
  );
}

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<ShellFallback />}>
      <SignedInShell>{children}</SignedInShell>
    </Suspense>
  );
}
