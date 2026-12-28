import type { Conflict } from "./schedule";

const list = new Intl.ListFormat("es");

/** Explica un conflicto desde el punto de vista de uno de sus partidos. */
export function conflictText(
  { kind, matchIds, players }: Conflict,
  matchId: string,
  labels: { match: (id: string) => string; player: (id: string) => string },
): string {
  const isLater = matchIds[1] === matchId;
  const otherId = isLater ? matchIds[0] : matchIds[1];
  const other = otherId ? labels.match(otherId) : "";
  const names = list.format(players.map(labels.player));
  const many = players.length > 1;
  switch (kind) {
    case "court":
      return `La pista está ocupada por ${other}.`;
    case "player":
      return `${names} ${many ? "juegan" : "juega"} a la vez en ${other}.`;
    case "order":
      return isLater
        ? `Empieza antes de que termine ${other}, que decide sus parejas.`
        : `No termina antes de que empiece ${other}, que depende de este partido.`;
    case "rest":
      return `Hay menos descanso del mínimo con ${other}${names && ` para ${names}`}.`;
    case "possible":
      return `${names} ${many ? "podrían" : "podría"} coincidir con ${other}, según los resultados.`;
    case "venue":
      return "Su pista ya no está disponible en la sede del torneo.";
    case "dates":
      return "Está fuera de los días del torneo.";
  }
}
