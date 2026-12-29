import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CourtSurface } from "@/components/brand/court-surface";
import { TournamentMeta } from "@/components/tournament-meta";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatCents } from "@/lib/money";
import { REGISTRATION_STATUS } from "@/modules/labels";
import { contactPhones } from "@/modules/notifications/contact";
import { getRegistrationByToken } from "@/modules/registrations/queries";

// La dirección da acceso a la inscripción: no debe indexarse ni enviarse a otras webs.
export const metadata: Metadata = {
  title: "Tu inscripción",
  robots: { index: false },
  referrer: "no-referrer",
};

export default async function RegistrationPage({ params }: PageProps<"/inscripcion/[token]">) {
  const registration = await getRegistrationByToken((await params).token);
  if (!registration) notFound();

  const { tournament, category, players, isPaid, price_cents: priceCents } = registration;
  const label = REGISTRATION_STATUS[registration.status];
  const phones = contactPhones();
  const confirmed = registration.status === "confirmed";

  return (
    <>
      <CourtSurface line={false}>
        <div className="mx-auto max-w-3xl px-4 pb-16 pt-10 md:px-6">
          <h1 className="headline text-6xl md:text-7xl">{confirmed ? "Estáis dentro" : "Sin plaza"}</h1>
        </div>
      </CourtSurface>
      <div className="relative mx-auto -mt-8 grid max-w-3xl gap-6 px-4 pb-12 md:px-6">
        <article className="rounded-lg border bg-card p-5 md:p-6">
          <Badge variant={label.variant}>{label.text}</Badge>
          <h2 className="title mt-3 text-3xl">{players.join(" / ")}</h2>
          <p className="mt-1 text-muted-foreground">{category.name}</p>
          <p className="mt-5 font-semibold">
            <Link href={`/torneos/${tournament.slug}`} className="text-blue underline underline-offset-4">
              {tournament.name}
            </Link>
          </p>
          <TournamentMeta
            className="mt-2"
            startsOn={tournament.starts_on}
            endsOn={tournament.ends_on}
            club={tournament.clubs}
          />
          <p className="mt-5 text-sm text-muted-foreground">Referencia {registration.reference}</p>
        </article>

        {confirmed ? (
          <>
            {priceCents > 0 && (
              <section aria-labelledby="pago" className="rounded-lg border bg-card p-5 md:p-6">
                <div className="flex items-baseline justify-between gap-4">
                  <h2 id="pago" className="title text-3xl">
                    Pago
                  </h2>
                  <p className="title text-3xl tabular-nums">{formatCents(priceCents)}</p>
                </div>
                <p className="mt-3 max-w-prose leading-relaxed">
                  {isPaid
                    ? "La organización ya ha anotado vuestro pago."
                    : "Se paga el día del torneo, un solo importe por la pareja."}
                </p>
              </section>
            )}
            <div>
              <Button asChild size="lg" className="w-full sm:w-fit">
                <Link href="/mi">Ir a mi competición</Link>
              </Button>
              <p className="mt-4 text-sm text-muted-foreground">
                Cada uno recibirá la confirmación en su correo. Si no podéis jugar o hay algún dato mal, avisad a la organización con la referencia.
              </p>
              {phones.length > 0 && (
                <p className="mt-2 flex flex-wrap gap-x-4 text-sm">
                  <span>Contacto de la organización:</span>
                  {phones.map(({ href, label }) => (
                    <a key={href} href={href} className="text-blue underline underline-offset-4">
                      {label}
                    </a>
                  ))}
                </p>
              )}
            </div>
          </>
        ) : (
          <section className="rounded-lg border bg-card p-5 md:p-6">
            <p className="max-w-prose leading-relaxed">
              Esta inscripción ya no ocupa plaza. Si queréis jugar y quedan plazas, podéis inscribiros de nuevo.
            </p>
            <Button asChild className="mt-5">
              <Link href={`/torneos/${tournament.slug}/inscripcion?categoria=${category.id}`}>
                Inscribirse de nuevo
              </Link>
            </Button>
          </section>
        )}
      </div>
    </>
  );
}
