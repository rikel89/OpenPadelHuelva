import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Download } from "lucide-react";
import { BracketView } from "@/components/bracket/bracket-view";
import { ShareDraw } from "@/components/bracket/share-draw";
import { CategoryTabs } from "@/components/category-tabs";
import { LiveUpdates } from "@/components/live-updates";
import { EmptyState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { liveUpdates } from "@/modules/competition/live";
import { getDraw, listDrawCategories } from "@/modules/competition/queries";
import { getTournamentBySlug, getVisiblePairs } from "@/modules/tournaments/queries";

export async function generateMetadata({ params }: PageProps<"/torneos/[slug]/cuadros">): Promise<Metadata> {
  const tournament = await getTournamentBySlug((await params).slug);
  return { title: tournament ? `Cuadros de ${tournament.name}` : "Torneo no encontrado" };
}

export default async function DrawsPage({ params, searchParams }: PageProps<"/torneos/[slug]/cuadros">) {
  const [{ slug }, { categoria }] = await Promise.all([params, searchParams]);
  const tournament = await getTournamentBySlug(slug);
  if (!tournament) notFound();
  const published = (await listDrawCategories(tournament.id)).filter(({ publishedId }) => publishedId);
  const selected = published.find((category) => category.slug === categoria) ?? published[0];
  const [draw, pairs] = await Promise.all([
    selected?.publishedId ? getDraw(selected.publishedId) : null,
    getVisiblePairs(tournament.id),
  ]);

  return (
    <div className="mx-auto max-w-[96rem] px-4 py-8 md:px-6 md:py-12">
      <Link href={`/torneos/${slug}`} className="text-sm text-blue underline underline-offset-4">
        {tournament.name}
      </Link>
      <h1 className="headline mt-2 text-6xl md:text-7xl">Cuadros</h1>
      <LiveUpdates {...liveUpdates([tournament])} className="mt-4" />
      {selected && draw ? (
        <>
          <Link
            href={`/torneos/${slug}/horarios`}
            className="mt-4 inline-block text-blue underline underline-offset-4"
          >
            Ver los partidos por hora y pista
          </Link>
          <div className="mt-6">
            <CategoryTabs
              current={selected.slug}
              items={published.map((category) => ({
                slug: category.slug,
                label: category.shortName,
                href: `/torneos/${slug}/cuadros?categoria=${category.slug}`,
              }))}
            />
          </div>
          <div className="mb-5 mt-8 flex flex-wrap items-center gap-3">
            <h2 className="title mr-auto text-3xl">{selected.name}</h2>
            <Button asChild variant="outline">
              <a href={`/torneos/${slug}/cuadros/pdf?categoria=${selected.slug}`}>
                <Download aria-hidden />
                Descargar PDF
              </a>
            </Button>
            <ShareDraw
              key={selected.slug}
              pdfHref={`/torneos/${slug}/cuadros/pdf?categoria=${selected.slug}`}
              pageHref={`/torneos/${slug}/cuadros?categoria=${selected.slug}`}
              title={`${tournament.name}, cuadro de ${selected.name.toLowerCase()}`}
            />
          </div>
          {/* La clave vuelve a centrar el cuadro al cambiar de categoría. */}
          <BracketView key={draw.id} states={draw.states} schedule={draw.schedule} pairs={pairs} />
          {published.length > 1 && (
            <a
              href={`/torneos/${slug}/cuadros/pdf`}
              className="mt-6 inline-block text-blue underline underline-offset-4"
            >
              Descargar los {published.length} cuadros en un PDF
            </a>
          )}
        </>
      ) : (
        <EmptyState
          className="mt-8"
          title="Todavía no hay cuadros"
          description="La organización los publicará aquí después del sorteo de cada categoría."
          action={
            <Button asChild variant="outline">
              <Link href={`/torneos/${slug}`}>Volver al torneo</Link>
            </Button>
          }
        />
      )}
    </div>
  );
}
