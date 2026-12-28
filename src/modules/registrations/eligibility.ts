/** Comprobaciones previas a inscribir. La base de datos repite las que dependen de otras parejas. */
import { ageOn } from "@/lib/dates";
import type { CompetitionRules } from "@/modules/competition/rules";

export type RegistrationWindow = {
  tournamentStatus: string;
  opensAt: string | null;
  closesAt: string | null;
};

export type WindowState = "not_available" | "not_open_yet" | "open" | "closed";

export function registrationWindow(input: RegistrationWindow, now: Date): WindowState {
  if (input.tournamentStatus !== "published") return "not_available";
  if (!input.opensAt || !input.closesAt) return "not_available";
  if (now < new Date(input.opensAt)) return "not_open_yet";
  if (now >= new Date(input.closesAt)) return "closed";
  return "open";
}

/** Lo mismo a partir de una fila de `tournaments`. */
export function tournamentWindow(
  row: { status: string; registration_opens_at: string | null; registration_closes_at: string | null },
  now: Date,
): WindowState {
  return registrationWindow(
    { tournamentStatus: row.status, opensAt: row.registration_opens_at, closesAt: row.registration_closes_at },
    now,
  );
}

export type PairProblem = "same_email" | "same_person";

type PairMember = { email: string; firstName: string; lastName: string; birthDate: string };

const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

/** Una pareja son dos personas distintas, aunque alguien escriba dos correos suyos. */
export function pairProblem(one: PairMember, two: PairMember): PairProblem | null {
  if (normalize(one.email) === normalize(two.email)) return "same_email";
  const samePerson =
    normalize(`${one.firstName} ${one.lastName}`) ===
      normalize(`${two.firstName} ${two.lastName}`) && one.birthDate === two.birthDate;
  return samePerson ? "same_person" : null;
}

const ADULT_AGE = 18;

export type AgeProblem = { minAge: number; decided: boolean };

/**
 * Edad el día de la inscripción. Sin edad mínima decidida no se inscribe a menores, porque tampoco
 * se sabe qué autorización necesitan (ver PENDING_DECISIONS.md).
 */
export function ageProblem(
  birthDate: string,
  today: string,
  rules: Pick<CompetitionRules, "minAge">,
): AgeProblem | null {
  const minAge = rules.minAge ?? ADULT_AGE;
  return ageOn(birthDate, today) < minAge ? { minAge, decided: rules.minAge !== undefined } : null;
}

/** Una reserva sin pagar deja de ocupar plaza al caducar, aunque su estado aún no haya cambiado. */
export function isHoldExpired(
  registration: { status: string; hold_expires_at: string | null },
  now: Date,
): boolean {
  return (
    registration.status === "pending_payment" &&
    registration.hold_expires_at !== null &&
    new Date(registration.hold_expires_at) <= now
  );
}
