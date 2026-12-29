/** Acepta solo rutas internas, para que un enlace de acceso no pueda llevar a otra web. */
export function safeNext(value: unknown, fallback = "/mi"): string {
  if (typeof value !== "string" || !value.startsWith("/")) return fallback;
  const base = "https://interno.invalid";
  try {
    const url = new URL(value, base);
    return url.origin === base ? `${url.pathname}${url.search}` : fallback;
  } catch {
    return fallback;
  }
}

/** Añade a una ruta el destino al que se iba, si lo hay. */
export const withNext = (path: string, next: string) =>
  next ? `${path}${path.includes("?") ? "&" : "?"}next=${encodeURIComponent(next)}` : path;
