const formatter = new Intl.NumberFormat("es-ES", {
  style: "currency",
  currency: "EUR",
  // En español, los números de cuatro cifras no llevan punto si no se pide.
  useGrouping: "always",
});

export function formatCents(cents: number): string {
  return formatter.format(cents / 100);
}
