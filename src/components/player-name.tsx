import Link from "next/link";

/** Nombre de un jugador, con enlace a su historial si se sabe quién es. */
export function PlayerName({ name, href }: { name: string; href: string | null }) {
  return href ? (
    <Link href={href} className="text-blue underline underline-offset-4">
      {name}
    </Link>
  ) : (
    name
  );
}
