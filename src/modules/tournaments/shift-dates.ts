const DAY = 86_400_000;

export type TournamentDates = { startsOn: string; endsOn: string; opensAt: string; closesAt: string };

/** Lleva las fechas de un torneo a otro primer día: conserva la duración, los días de antelación y las horas. */
export function shiftDates(source: TournamentDates, startsOn: string): TournamentDates {
  const days = Math.round((Date.parse(startsOn) - Date.parse(source.startsOn)) / DAY);
  // Mientras se escribe el año, el navegador da fechas como 0002-06-12: aún no hay nada que calcular.
  if (!Number.isFinite(days) || startsOn < "2000") return { startsOn, endsOn: "", opensAt: "", closesAt: "" };
  const shift = (value: string) =>
    value && new Date(Date.parse(value.slice(0, 10)) + days * DAY).toISOString().slice(0, 10) + value.slice(10);
  return {
    startsOn,
    endsOn: shift(source.endsOn),
    opensAt: shift(source.opensAt),
    closesAt: shift(source.closesAt),
  };
}
