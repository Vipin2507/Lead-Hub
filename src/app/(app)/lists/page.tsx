import type { Metadata } from "next";
import Link from "next/link";
import { ListsWorkspace } from "@/components/lists/lists-workspace";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Lists",
};

export default function ListsPage() {
  return (
    <div className="flex flex-col gap-phi-21">
      <header className="flex flex-col gap-phi-8 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-col gap-phi-8">
          <p className="text-dense font-medium text-link">Lists</p>
          <h1 className="text-heading font-medium tracking-tight">Lead lists</h1>
        </div>
        <Button asChild>
          <Link href="/leads">Create from leads</Link>
        </Button>
      </header>
      <ListsWorkspace />
    </div>
  );
}
