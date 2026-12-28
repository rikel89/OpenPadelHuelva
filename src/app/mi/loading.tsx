import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div role="status" className="mx-auto grid max-w-6xl gap-4 px-4 py-10 md:px-6">
      <span className="sr-only">Cargando…</span>
      <Skeleton className="h-14 w-2/3" />
      <Skeleton className="h-6 w-1/3" />
      <Skeleton className="mt-4 h-72" />
    </div>
  );
}
