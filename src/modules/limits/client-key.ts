import { createHmac } from "node:crypto";
import { isIPv4, isIPv6 } from "node:net";

/**
 * Conexión de la que viene una petición. Una conexión IPv6 dispone de millones de direcciones con el
 * mismo comienzo, así que se agrupan por sus cuatro primeros bloques.
 */
export function clientNetwork(forwardedFor: string | null): string {
  const ip = (forwardedFor ?? "").split(",")[0].trim().toLowerCase();
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(ip)?.[1];
  if (mapped) return mapped;
  if (isIPv4(ip)) return ip;
  if (!isIPv6(ip)) return "desconocida";

  const [head, tail] = ip.split("%")[0].split("::");
  const start = head ? head.split(":") : [];
  const end = tail ? tail.split(":") : [];
  const blocks =
    tail === undefined ? start : [...start, ...Array(Math.max(0, 8 - start.length - end.length)).fill("0"), ...end];
  return `${blocks.slice(0, 4).map((block) => parseInt(block, 16).toString(16)).join(":")}::/64`;
}

/** Código irreversible sin la clave: la dirección IP es un dato personal y no se guarda. */
export function clientKey(network: string, secret: string): string {
  return createHmac("sha256", secret).update(network).digest("hex");
}
