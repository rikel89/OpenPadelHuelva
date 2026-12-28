import { z } from "zod";
import { playerInputSchema } from "@/modules/players/schema";

export const PLAYER_SLOTS = ["one", "two"] as const;
export type PlayerSlot = (typeof PLAYER_SLOTS)[number];

const PLAYER_FIELDS = Object.keys(playerInputSchema.shape) as (keyof typeof playerInputSchema.shape)[];

const accepted = (message: string) => z.literal("on", message);

export const pairFormSchema = z.object({
  categoryId: z.uuid("Elige una categoría."),
  /** Precio que se mostraba al enviar, para no reservar a un precio distinto. */
  priceCents: z.coerce.number().int().min(0),
  idempotencyKey: z.uuid(),
  one: playerInputSchema,
  two: playerInputSchema,
  notes: z.string().trim().max(1000, "Usa como máximo 1000 caracteres."),
  acceptTerms: accepted("Tienes que aceptarlo para poder inscribirte."),
  partnerAgrees: accepted("Necesitas el permiso de tu pareja para inscribirla."),
});

/** Lee los campos `one.firstName`, `two.email`... que envía el formulario. */
export function readPairForm(formData: FormData) {
  const text = (name: string) => String(formData.get(name) ?? "");
  const player = (slot: PlayerSlot) =>
    Object.fromEntries(PLAYER_FIELDS.map((field) => [field, text(`${slot}.${field}`)]));
  return {
    categoryId: text("categoryId"),
    priceCents: text("priceCents"),
    idempotencyKey: text("idempotencyKey"),
    one: player("one"),
    two: player("two"),
    notes: text("notes"),
    acceptTerms: text("acceptTerms"),
    partnerAgrees: text("partnerAgrees"),
  };
}
