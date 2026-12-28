import * as React from "react";
import { cn } from "@/lib/utils";

/** Desplegable nativo: en el móvil abre el selector del sistema. */
export function Select({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      data-slot="select"
      className={cn(
        "h-12 w-full rounded-lg border border-input bg-card px-3 text-base text-foreground disabled:opacity-60 aria-invalid:border-destructive",
        className,
      )}
      {...props}
    />
  );
}
