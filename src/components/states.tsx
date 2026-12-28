import { cn } from "@/lib/utils";

/** Pantalla o sección sin datos: qué ocurre y qué se puede hacer. */
export function EmptyState({
  title,
  description,
  action,
  className,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("rounded-lg border border-dashed border-input p-6", className)}>
      <h2 className="title text-2xl">{title}</h2>
      <p className="mt-2 max-w-prose text-muted-foreground">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** Plazas ocupadas sobre el total, con texto equivalente a la barra. */
export function OccupancyBar({ taken, capacity }: { taken: number; capacity: number }) {
  const percent = capacity > 0 ? Math.min(100, Math.round((taken / capacity) * 100)) : 0;
  return (
    <div className="flex items-center gap-3">
      <div aria-hidden className="hidden h-2 min-w-16 flex-1 overflow-hidden sm:block rounded-full bg-muted">
        <div className="h-full rounded-full bg-blue" style={{ width: `${percent}%` }} />
      </div>
      <span className="w-11 text-right text-sm tabular-nums">{percent}&nbsp;%</span>
    </div>
  );
}
