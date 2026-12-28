const formatter = new Intl.NumberFormat("es-ES", {
  style: "currency",
  currency: "EUR",
  // En español, los números de cuatro cifras no llevan punto si no se pide.
  useGrouping: "always",
});

export function formatCents(cents: number): string {
  return formatter.format(cents / 100);
}

/** "35", "35,5" o "35.50" en céntimos; `null` si no es un importe válido. No admite separador de miles. */
export function parseEuros(value: string): number | null {
  const match = /^(\d{1,4})(?:[.,](\d{1,2}))?$/.exec(value.trim());
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

/** Céntimos tal como se escriben en un campo: "35" o "35,50". */
export function centsToInput(cents: number): string {
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2).replace(".", ",");
}
