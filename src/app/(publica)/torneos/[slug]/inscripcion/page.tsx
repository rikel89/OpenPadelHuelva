import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CourtSurface } from "@/components/brand/court-surface";
import { EmptyState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { formatDateRange, today } from "@/lib/dates";
import { getSessionUser } from "@/modules/auth/session";
import { getMyPlayer } from "@/modules/players/queries";
import { tournamentWindow } from "@/modules/registrations/eligibility";
import { getAvailability, getTournamentBySlug } from "@/modules/tournaments/queries";
import { PairForm } from "./pair-form";

export const metadata: Metadata = { title: "Inscribir pareja" };

export default async function RegisterPairPage({
  params,
  searchParams,
}: PageProps<"/torneos/[slug]/inscripcion">) {
  const tournament = await getTournamentBySlug((await params).slug);
  if (!tournament) notFound();
  const { categoria } = await searchParams;
  const [availability, user] = await Promise.all([getAvailability(tournament.id), getSessionUser()]);
  const me = user && (await getMyPlayer(user.id));

  const categories = tournament.tournament_categories
    .sort((a, b) => a.categories.sort_order - b.categories.sort_order)
    .map((category) => ({
      id: category.id,
      name: category.categories.name,
      priceCents: category.price_cents,
      isOpen: category.is_open,
      available: availability.get(category.id)?.available ?? 0,
    }));
  const isOpen = tournamentWindow(tournament, new Date()) === "open";
  const back = (
    <Button asChild>
      <Link href={`/torneos/${tournament.slug}`}>Volver al torneo</Link>
    </Button>
  );

  return (
    <>
      <CourtSurface line={false}>
        <div className="mx-auto max-w-3xl px-4 pb-16 pt-10 md:px-6">
          <h1 className="headline text-6xl md:text-7xl">Inscribe a tu pareja</h1>
          <p className="mt-3 text-white/85">
            {tournament.name}, {formatDateRange(tournament.starts_on, tournament.ends_on)}
          </p>
        </div>
      </CourtSurface>
      <div className="relative mx-auto -mt-8 max-w-3xl px-4 pb-12 md:px-6">
        {!isOpen ? (
          <EmptyState
            className="border-solid bg-card"
            title="Inscripción cerrada"
            description="Este torneo no admite inscripciones ahora mismo. En su página puedes ver el plazo."
            action={back}
          />
        ) : !categories.some((category) => category.isOpen && category.available > 0) ? (
          <EmptyState
            className="border-solid bg-card"
            title="No quedan plazas"
            description="Todas las categorías están completas o cerradas. Si alguien no completa su pago, su plaza volverá a aparecer."
            action={back}
          />
        ) : (
          <PairForm
            slug={tournament.slug}
            idempotencyKey={randomUUID()}
            categories={categories}
            selected={typeof categoria === "string" ? categoria : undefined}
            hasRegulations={Boolean(tournament.regulations)}
            holdMinutes={tournament.hold_minutes}
            today={today()}
            me={
              me
                ? {
                    firstName: me.first_name,
                    lastName: me.last_name,
                    email: me.email,
                    phone: me.phone,
                    birthDate: me.birth_date,
                  }
                : undefined
            }
          />
        )}
      </div>
    </>
  );
}
