/** Nombre de la ronda contando desde la final: vale para cualquier tamaño de cuadro. */
export function roundName(round: number, totalRounds: number): string {
  const fromFinal = totalRounds - round;
  if (round < 1 || fromFinal < 0) throw new RangeError("Ronda fuera del cuadro");
  return ["Final", "Semifinales", "Cuartos", "Octavos", "Dieciseisavos"][fromFinal] ?? `Ronda ${round}`;
}
