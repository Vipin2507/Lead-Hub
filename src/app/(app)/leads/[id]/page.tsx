import { Suspense } from "react";
import { LeadDetail } from "@/components/leads/lead-detail";
import { Skeleton } from "@/components/ui/skeleton";

export default function LeadDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<Skeleton className="h-40 w-full" />}>
      <LeadDetailLoader params={params} />
    </Suspense>
  );
}

async function LeadDetailLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <LeadDetail leadId={id} />;
}
