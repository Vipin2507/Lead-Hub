import { Suspense } from "react";
import { ImportSummary } from "@/components/imports/import-summary";
import { Skeleton } from "@/components/ui/skeleton";

export default function ImportSummaryPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<Skeleton className="h-40 w-full" />}>
      <ImportSummaryLoader params={params} />
    </Suspense>
  );
}

async function ImportSummaryLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ImportSummary batchId={id} />;
}
