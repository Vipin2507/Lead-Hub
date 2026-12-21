import type { Metadata } from "next";
import { DuplicatesWorkspace } from "@/components/duplicates/duplicates-workspace";

export const metadata: Metadata = {
  title: "Duplicates",
};

export default function DuplicatesPage() {
  return (
    <div className="flex flex-col gap-phi-21">
      <header className="flex flex-col gap-phi-8">
        <p className="text-dense font-medium text-link">Duplicates</p>
        <h1 className="text-heading font-medium tracking-tight">Review and merge</h1>
      </header>
      <DuplicatesWorkspace />
    </div>
  );
}
