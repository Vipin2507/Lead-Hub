import type { Metadata } from "next";
import { ImportWizard } from "@/components/imports/import-wizard";
import { maxImportMegabytes } from "@/lib/imports/limits";

export const metadata: Metadata = {
  title: "Import",
};

export default function ImportPage() {
  return <ImportWizard maxMegabytes={maxImportMegabytes()} />;
}
