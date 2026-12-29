import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PlayerHistoryView } from "@/components/history/player-history";
import { EmptyState } from "@/components/states";
import { ageOn, formatDate, today } from "@/lib/dates";
import { getPlayer, listPlayerReviews } from "@/modules/admin/queries";
import { requireAdmin } from "@/modules/auth/session";
import { getPlayerHistory } from "@/modules/players/history-queries";
import { PlayerForm } from "./player-form";
import { ReviewPanel } from "./review-panel";

export const metadata: Metadata = { title: "Ficha de jugador" };

export default async function AdminPlayerPage({ params }: PageProps<"/admin/jugadores/[id]">) {
  await requireAdmin("/admin/jugadores");
  const { id } = await params;
  const player = z.uuid().safeParse(id).success ? await getPlayer(id) : null;
  if (!player) notFound();
  const [{ entries: history }, reviews] = await Promise.all([getPlayerHistory(id), listPlayerReviews(player)]);
  const values = {
    firstName: player.first_name,
    lastName: player.last_name,
    email: player.email,
    phone: player.phone,
    birthDate: player.birth_date,
  };

  const contact = [
    { label: "Correo", value: player.email },
    { label: "Teléfono", value: player.phone },
    { label: "Nacimiento", value: `${formatDate(player.birth_date)} (${ageOn(player.birth_date, today())} años)` },
  ];
  return (
    <div className="max-w-4xl">
      <Link href="/admin/jugadores" className="text-sm text-blue underline underline-offset-4">
        Jugadores
      </Link>
      <h1 className="headline mt-2 text-5xl md:text-6xl">
        {player.first_name} {player.last_name}
      </h1>
      <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-3 text-sm">
        {contact.map(({ label, value }) => (
          <div key={label}>
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="break-all font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <a href="#datos" className="mb-8 mt-4 inline-block text-sm text-blue underline underline-offset-4">
        Corregir datos
      </a>
      {reviews.length > 0 && (
        <section aria-labelledby="revisar" className="mb-10">
          <h2 id="revisar" className="title text-3xl">
            Datos por revisar
          </h2>
          <p className="mb-4 mt-2 max-w-prose text-sm text-muted-foreground">
            Alguien se inscribió con este correo y otros datos. Si se trata de otra persona, no elijas
            ninguno: cancela esa inscripción y pide que la repitan con su propio correo.
          </p>
          <ul className="grid gap-4">
            {reviews.map((review) => (
              <ReviewPanel key={review.registrationId} review={review} />
            ))}
          </ul>
        </section>
      )}
      <h2 className="title mb-4 text-3xl">Historial</h2>
      {history.length > 0 ? (
        <PlayerHistoryView history={history} basePath="/admin/jugadores" />
      ) : (
        <EmptyState
          title="Sin historial"
          description="Aparecerá cuando se anote el primer resultado de alguna de sus parejas."
        />
      )}
      <section aria-labelledby="datos" className="mt-12">
        <h2 id="datos" className="title mb-4 text-3xl">
          Corregir datos
        </h2>
        {/* Si la ficha cambia al revisar una inscripción, el formulario se vuelve a cargar. */}
        <PlayerForm key={reviews.length} id={id} player={values} />
      </section>
    </div>
  );
}
