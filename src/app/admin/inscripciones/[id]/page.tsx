import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EmptyState } from "@/components/states";
import { today } from "@/lib/dates";
import { requireAdmin } from "@/modules/auth/session";
import { canSubstitute, getPairForSubstitution } from "@/modules/registrations/substitution";
import { SubstitutionForm } from "./substitution-form";

export const metadata: Metadata = { title: "Sustituir a un jugador" };

export default async function SubstitutionPage({ params }: PageProps<"/admin/inscripciones/[id]">) {
  await requireAdmin("/admin/inscripciones");
  const pair = await getPairForSubstitution((await params).id);
  if (!pair) notFound();
  return (
    <div className="max-w-3xl">
      <Link
        href={`/admin/inscripciones?torneo=${pair.tournament.slug}`}
        className="text-sm text-blue underline underline-offset-4"
      >
        Inscripciones
      </Link>
      <h1 className="headline mt-2 text-5xl md:text-6xl">Sustituir a un jugador</h1>
      <p className="mt-3">
        {pair.tournament.name}, {pair.category}
      </p>
      {canSubstitute(pair) ? (
        <>
          <p className="mb-6 mt-3 max-w-prose text-sm text-muted-foreground">
            La pareja conserva su plaza, su cobro y su sitio en el cuadro. Los partidos ya jugados se quedan en el
            historial de quien sale. Los tres reciben un correo.
          </p>
          <SubstitutionForm registrationId={pair.id} players={pair.players} today={today()} />
        </>
      ) : (
        <EmptyState
          className="mt-6"
          title="No se puede sustituir"
          description="Solo se puede en inscripciones confirmadas de un torneo que no haya terminado ni esté cancelado."
        />
      )}
    </div>
  );
}
