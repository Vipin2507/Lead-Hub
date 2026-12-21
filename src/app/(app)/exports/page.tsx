import type { Metadata } from "next";
import { ExportsHistory } from "@/components/exports/exports-history";

export const metadata: Metadata = {
  title: "Exports",
};

export default function ExportsPage() {
  return (
    <div className="flex flex-col gap-phi-21">
      <header className="flex flex-col gap-phi-8">
        <p className="text-dense font-medium text-link">Exports</p>
        <h1 className="text-heading font-medium tracking-tight">Export history</h1>
      </header>
      <ExportsHistory />
    </div>
  );
}
