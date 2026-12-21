import type { Metadata } from "next";
import { SuppressionAdmin } from "@/components/admin/suppression-admin";

export const metadata: Metadata = {
  title: "Suppression",
};

export default function SuppressionPage() {
  return (
    <div className="flex flex-col gap-phi-21">
      <header className="flex flex-col gap-phi-8">
        <p className="text-dense font-medium text-link">Suppression</p>
        <h1 className="text-heading font-medium tracking-tight">Suppression list</h1>
      </header>
      <SuppressionAdmin />
    </div>
  );
}
