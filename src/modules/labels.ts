import type { BadgeVariant } from "@/components/ui/badge";
import type { Database } from "@/lib/supabase/database.types";
import { isHoldExpired } from "@/modules/registrations/eligibility";

type Enums = Database["public"]["Enums"];
type Label = { text: string; variant: BadgeVariant };

export const TOURNAMENT_STATUS: Record<Enums["tournament_status"], Label> = {
  draft: { text: "Borrador", variant: "neutral" },
  published: { text: "Publicado", variant: "info" },
  in_progress: { text: "En curso", variant: "default" },
  finished: { text: "Finalizado", variant: "neutral" },
  archived: { text: "Archivado", variant: "neutral" },
  cancelled: { text: "Cancelado", variant: "danger" },
};

const REGISTRATION_STATUS: Record<Enums["registration_status"], Label> = {
  pending_payment: { text: "Pendiente de pago", variant: "warning" },
  confirmed: { text: "Confirmada", variant: "default" },
  cancelled: { text: "Cancelada", variant: "danger" },
  refunded: { text: "Reembolsada", variant: "neutral" },
};

/** Estado visible: una reserva caducada ya no espera ningún pago. */
export function registrationLabel(
  registration: { status: Enums["registration_status"]; hold_expires_at: string | null },
  now: Date,
): Label {
  return isHoldExpired(registration, now)
    ? { text: "Reserva caducada", variant: "neutral" }
    : REGISTRATION_STATUS[registration.status];
}

export const BRACKET_LABEL: Record<Enums["bracket_kind"], string> = {
  main: "Absoluto",
  consolation: "Consolación",
};

export const CATEGORY_GENDER: Record<Enums["category_gender"], string> = {
  male: "Masculina",
  female: "Femenina",
  mixed: "Mixta",
};
