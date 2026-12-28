/** Comprobaciones previas a inscribir. La base de datos repite las que dependen de otras parejas. */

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
