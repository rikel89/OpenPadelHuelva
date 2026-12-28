import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Botón de guardar con el resultado al lado, que se anuncia al cambiar. */
export function FormFooter({
  label,
  pending,
  saved,
  message,
}: {
  label: string;
  pending: boolean;
  saved: boolean;
  message?: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <Button type="submit" disabled={pending}>
        {pending ? "Guardando…" : label}
      </Button>
      <p role="status" className="text-sm font-medium">
        {saved && (
          <span className="flex items-center gap-1.5 text-blue">
            <Check aria-hidden className="size-5" />
            Cambios guardados
          </span>
        )}
        {message && !pending && <span className="text-destructive">{message}</span>}
      </p>
    </div>
  );
}
