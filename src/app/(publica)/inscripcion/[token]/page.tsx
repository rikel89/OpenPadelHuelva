import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CourtSurface } from "@/components/brand/court-surface";
import { TournamentMeta } from "@/components/tournament-meta";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatTime } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import { registrationLabel } from "@/modules/labels";
import { isHoldExpired } from "@/modules/registrations/eligibility";
import { getRegistrationByToken } from "@/modules/registrations/queries";
import { HoldCountdown } from "./hold-countdown";
import { PaymentStep } from "./payment-step";
import { ReleaseButton } from "./release-button";

// La dirección da acceso a la reserva: no debe indexarse ni enviarse a otras webs.
export const metadata: Metadata = {
  title: "Tu reserva",
  robots: { index: false },
  referrer: "no-referrer",
};

export default async function RegistrationPage({ params }: PageProps<"/inscripcion/[token]">) {
  const { token } = await params;
  const registration = await getRegistrationByToken(token);
  if (!registration) notFound();

  const now = new Date();
  const { tournament, category, players, status, hold_expires_at: expiresAt } = registration;
  const label = registrationLabel(registration, now);
  const onHold = status === "pending_payment" && expiresAt !== null && !isHoldExpired(registration, now);
  const closed = !onHold && status !== "confirmed";

  return (
    <>
      <CourtSurface line={false}>
        <div className="mx-auto max-w-3xl px-4 pb-16 pt-10 md:px-6">
          <h1 className="headline text-6xl md:text-7xl">
            {onHold ? "Plaza reservada" : status === "confirmed" ? "Estáis dentro" : "Sin plaza"}
          </h1>
          {onHold && (
            <p className="mt-3 text-lg">
              Hasta las {formatTime(expiresAt)}.{" "}
              <HoldCountdown key={expiresAt} remainingMs={new Date(expiresAt).getTime() - now.getTime()} />
            </p>
          )}
        </div>
      </CourtSurface>
      <div className="relative mx-auto -mt-8 grid max-w-3xl gap-6 px-4 pb-12 md:px-6">
        <article className="rounded-lg border bg-card p-5 md:p-6">
          <Badge variant={label.variant}>{label.text}</Badge>
          <h2 className="title mt-3 text-3xl">{players.join(" / ")}</h2>
          <p className="mt-1 text-muted-foreground">{category.name}</p>
          <p className="mt-5 font-semibold">{tournament.name}</p>
          <TournamentMeta
            className="mt-2"
            startsOn={tournament.starts_on}
            endsOn={tournament.ends_on}
            club={tournament.clubs}
          />
          <p className="mt-5 text-sm text-muted-foreground">Referencia {registration.reference}</p>
        </article>

        {onHold && (
          <>
            <PaymentStep amount={formatCents(registration.price_cents)} />
            <ReleaseButton token={token} />
          </>
        )}
        {status === "confirmed" && (
          <Button asChild size="lg" className="w-full sm:w-fit">
            <Link href="/mi">Ir a mi competición</Link>
          </Button>
        )}
        {closed && (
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
