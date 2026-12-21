import type { Metadata } from "next";
import Link from "next/link";
import { ImportsHistory } from "@/components/imports/imports-history";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Imports",
};

export default function ImportsPage() {
  return (
    <div className="flex flex-col gap-phi-21">
      <header className="flex flex-col gap-phi-8 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-col gap-phi-8">
          <p className="text-dense font-medium text-link">Import</p>
          <h1 className="text-heading font-medium tracking-tight">Import history</h1>
        </div>
        <Button asChild>
          <Link href="/import">New import</Link>
        </Button>
      </header>
      <ImportsHistory />
    </div>
  );
}
