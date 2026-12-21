import { Suspense } from "react";
import { ListDetail } from "@/components/lists/list-detail";
import { Skeleton } from "@/components/ui/skeleton";

export default function ListDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<Skeleton className="h-40 w-full" />}>
      <ListDetailLoader params={params} />
    </Suspense>
  );
}

async function ListDetailLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ListDetail listId={id} />;
}
