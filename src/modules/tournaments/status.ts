import type { Database } from "@/lib/supabase/database.types";

export type TournamentStatus = Database["public"]["Enums"]["tournament_status"];

export type StatusChange = {
  to: TournamentStatus;
  label: string;
  /** Qué verán los jugadores después del cambio. */
  effect: string;
  /** Cambios que conviene confirmar antes de aplicarlos. */
  confirm?: boolean;
};

const CHANGES: Record<TournamentStatus, StatusChange[]> = {
  draft: [
    { to: "published", label: "Publicar", effect: "El torneo aparece en la web pública." },
  ],
  published: [
    {
      to: "in_progress",
      label: "Empezar torneo",
      effect: "El torneo pasa a estar en curso y deja de admitir inscripciones.",
      confirm: true,
    },
    { to: "draft", label: "Volver a borrador", effect: "El torneo desaparece de la web pública." },
    {
      to: "cancelled",
      label: "Cancelar torneo",
      effect:
        "El torneo sale de la lista pública y no admite inscripciones. Las inscripciones y los pagos no cambian. Se avisa por correo a todos los inscritos.",
      confirm: true,
    },
  ],
  in_progress: [
    {
      to: "finished",
      label: "Finalizar torneo",
      effect: "El torneo pasa a «Torneos anteriores» en la web, con sus cuadros y resultados.",
      confirm: true,
    },
    {
      to: "published",
      label: "Volver a publicado",
      effect: "El torneo admite inscripciones de nuevo si el plazo sigue abierto.",
    },
    {
      to: "cancelled",
      label: "Cancelar torneo",
      effect:
        "El torneo sale de la lista pública. Las inscripciones y los pagos no cambian. Se avisa por correo a todos los inscritos.",
      confirm: true,
    },
  ],
  finished: [
    { to: "archived", label: "Archivar", effect: "El torneo se conserva, pero deja de salir en la lista de la web." },
    { to: "in_progress", label: "Reabrir torneo", effect: "El torneo vuelve a estar en curso." },
  ],
  archived: [
    { to: "finished", label: "Recuperar", effect: "El torneo vuelve a figurar como finalizado, en «Torneos anteriores»." },
  ],
  cancelled: [
    { to: "published", label: "Reactivar", effect: "El torneo vuelve a la web pública y se avisa a quienes recibieron la cancelación." },
    { to: "archived", label: "Archivar", effect: "El torneo se conserva como archivado." },
  ],
};

/** Cambios de estado posibles. Con inscripciones, un torneo ya no puede volver a borrador. */
export function statusChanges(from: TournamentStatus, hasRegistrations: boolean): StatusChange[] {
  return CHANGES[from].filter(({ to }) => to !== "draft" || !hasRegistrations);
}

export function canChangeStatus(from: TournamentStatus, to: TournamentStatus): boolean {
  return CHANGES[from].some((change) => change.to === to);
}
