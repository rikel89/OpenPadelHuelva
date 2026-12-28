type Candidate = { slug: string; status: string; starts_on: string; ends_on: string };

/** Torneo que se muestra en el panel: el pedido, el que se juega, el siguiente o el último. */
export function selectTournament<T extends Candidate>(
  tournaments: T[],
  slug: string | undefined,
  today: string,
): T | undefined {
  const active = tournaments.filter((t) => t.status !== "draft" && t.status !== "cancelled");
  return (
    tournaments.find((t) => t.slug === slug) ??
    active.find((t) => t.status === "in_progress") ??
    active.find((t) => t.ends_on >= today) ??
    active.at(-1) ??
    tournaments[0]
  );
}
