/** Dirección web a partir del nombre: "Torneo de Ñora 2027" pasa a "torneo-de-nora-2027". */
export function slugify(name: string): string {
  const slug = name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/ª|º/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "torneo";
}
