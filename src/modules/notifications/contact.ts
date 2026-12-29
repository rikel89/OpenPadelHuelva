import { normalizePhone } from "@/modules/players/schema";

export type ContactPhone = { label: string; href: string };

/**
 * Teléfonos de la organización que salen en los avisos, desde CONTACT_PHONES, separados por comas.
 * No están en el código porque el repositorio es público.
 */
export function contactPhones(value: string | undefined = process.env.CONTACT_PHONES): ContactPhone[] {
  return (value ?? "")
    .split(",")
    .map(normalizePhone)
    .filter((phone) => /^\+[1-9]\d{6,14}$/.test(phone))
    .map((phone) => ({
      label: phone.replace(/^\+34(\d{3})(\d{3})(\d{3})$/, "$1 $2 $3"),
      href: `tel:${phone}`,
    }));
}
