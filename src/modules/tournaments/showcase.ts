/** Textos con los que la portada resume un torneo. */
import { formatDate } from "@/lib/dates";
import { tournamentWindow } from "@/modules/registrations/eligibility";
import type { Database } from "@/lib/supabase/database.types";

type Gender = Database["public"]["Enums"]["category_gender"];

export function stageText(
  tournament: Parameters<typeof tournamentWindow>[0],
  now: Date,
): string {
  if (tournament.status === "in_progress") return "Se está jugando";
  if (tournament.status === "finished") return "Terminado";
  switch (tournamentWindow(tournament, now)) {
    case "open":
      return "Inscripción abierta";
    case "not_open_yet":
      return `Inscripción desde el ${formatDate(tournament.registration_opens_at!)}`;
    case "closed":
      return "Inscripción cerrada";
    case "not_available":
      return "Próxima convocatoria";
  }
}

const GENDERS: { gender: Gender; label: string; plural: string }[] = [
  { gender: "male", label: "Masculina", plural: "masculinas" },
  { gender: "female", label: "Femenina", plural: "femeninas" },
  { gender: "mixed", label: "Mixta", plural: "mixtas" },
];

/** Agrupa por modalidad, en orden fijo y sin modalidades vacías. */
export function groupByGender<T extends { gender: Gender }>(categories: T[]) {
  return GENDERS.map(({ gender, label }) => ({
    gender,
    label,
    categories: categories.filter((category) => category.gender === gender),
  })).filter((group) => group.categories.length > 0);
}

/** "Masculinas y femeninas", según las modalidades que haya. */
export function gendersText(genders: Gender[]): string {
  const names = GENDERS.filter(({ gender }) => genders.includes(gender)).map(({ plural }) => plural);
  const text = new Intl.ListFormat("es", { type: "conjunction" }).format(names);
  return text.charAt(0).toUpperCase() + text.slice(1);
}
