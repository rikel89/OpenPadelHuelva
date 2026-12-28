import type { Metadata } from "next";
import Link from "next/link";
import { listClubs } from "@/modules/admin/queries";
import { requireAdmin } from "@/modules/auth/session";
import { TournamentForm } from "../tournament-form";

export const metadata: Metadata = { title: "Nuevo torneo" };

export default async function NewTournamentPage() {
  await requireAdmin("/admin/torneos/nuevo");
  const clubs = await listClubs();
  return (
    <div className="max-w-4xl">
      <Link href="/admin/torneos" className="text-sm text-blue underline underline-offset-4">
        Todos los torneos
      </Link>
      <h1 className="headline mt-3 text-5xl md:text-6xl">Nuevo torneo</h1>
      <p className="mb-6 mt-3 max-w-prose text-muted-foreground">
        Se guarda como borrador y solo lo ve la organización. Después eliges sus categorías, plazas y
        precios, y lo publicas cuando quieras.
      </p>
      <TournamentForm clubs={clubs} />
    </div>
  );
}
