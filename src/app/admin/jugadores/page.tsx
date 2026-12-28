import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader } from "@/components/ui/table";
import { ageOn, formatDate } from "@/lib/dates";
import { listPlayers, PLAYERS_PAGE_SIZE } from "@/modules/admin/queries";
import { requireAdmin } from "@/modules/auth/session";

export const metadata: Metadata = { title: "Jugadores" };

export default async function AdminPlayersPage({ searchParams }: PageProps<"/admin/jugadores">) {
  await requireAdmin("/admin/jugadores");
  const params = await searchParams;
  const search = typeof params.q === "string" ? params.q.slice(0, 100) : "";
  const page = Math.min(10_000, Math.max(1, Number.parseInt(String(params.pagina), 10) || 1));
  const { players, total } = await listPlayers({ search, page });
  const pages = Math.max(1, Math.ceil(total / PLAYERS_PAGE_SIZE));
  const today = new Date().toISOString().slice(0, 10);
  const pageHref = (target: number) =>
    `/admin/jugadores?${new URLSearchParams({ ...(search && { q: search }), pagina: String(target) })}`;

  return (
    <>
      <h1 className="headline text-5xl md:text-6xl">Jugadores</h1>
      <form className="mt-6 flex max-w-lg items-end gap-2" role="search">
        <div className="flex-1">
          <Label htmlFor="q">Nombre, apellidos o correo</Label>
          <Input id="q" name="q" type="search" defaultValue={search} className="mt-2" />
        </div>
        <Button type="submit" variant="secondary" className="h-12">
          Buscar
        </Button>
      </form>
      <p className="mt-5 text-sm text-muted-foreground" role="status">
        {total === 1 ? "1 jugador" : `${total} jugadores`}
      </p>
      <div className="mt-3">
        {players.length > 0 ? (
          <Table>
            <TableHeader>
              <tr>
                <TableHead>Jugador</TableHead>
                <TableHead className="hidden sm:table-cell">Teléfono</TableHead>
                <TableHead className="hidden md:table-cell">Nacimiento</TableHead>
                <TableHead>Edad</TableHead>
              </tr>
            </TableHeader>
            <TableBody>
              {players.map((player) => (
                <tr key={player.player_id}>
                  <TableCell>
                    <Link
                      href={`/admin/jugadores/${player.player_id}`}
                      className="font-semibold text-blue underline underline-offset-4"
                    >
                      {player.last_name}, {player.first_name}
                    </Link>
                    <span className="block break-all text-xs text-muted-foreground">{player.email}</span>
                  </TableCell>
                  <TableCell className="hidden tabular-nums sm:table-cell">{player.phone}</TableCell>
                  <TableCell className="hidden tabular-nums md:table-cell">
                    {formatDate(player.birth_date)}
                  </TableCell>
                  <TableCell className="tabular-nums">{ageOn(player.birth_date, today)}</TableCell>
                </tr>
              ))}
            </TableBody>
          </Table>
        ) : (
          <EmptyState
            title={search ? "Ningún jugador coincide" : "Todavía no hay jugadores"}
            description={
              search
                ? "Prueba con menos letras o busca por el correo."
                : "Los perfiles se crean con la primera inscripción de cada persona."
            }
          />
        )}
      </div>
      {pages > 1 && (
        <nav aria-label="Páginas" className="mt-5 flex items-center gap-3">
          {page > 1 && (
            <Button asChild variant="outline">
              <Link href={pageHref(page - 1)}>Anterior</Link>
            </Button>
          )}
          <span className="text-sm text-muted-foreground">
            Página {page} de {pages}
          </span>
          {page < pages && (
            <Button asChild variant="outline">
              <Link href={pageHref(page + 1)}>Siguiente</Link>
            </Button>
          )}
        </nav>
      )}
    </>
  );
}
