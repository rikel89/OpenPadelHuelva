import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CategoryTabs } from "@/components/category-tabs";
import { PairList } from "@/components/pair-list";
import { EmptyState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { getSessionUser } from "@/modules/auth/session";
import { listDrawCategories } from "@/modules/competition/queries";
import { getTournamentBySlug, listConfirmedPairs } from "@/modules/tournaments/queries";

export async function generateMetadata({ params }: PageProps<"/torneos/[slug]/parejas">): Promise<Metadata> {
  const tournament = await getTournamentBySlug((await params).slug);
  return { title: tournament ? `Parejas de ${tournament.name}` : "Torneo no encontrado" };
}

const countText = (count: number) => (count === 1 ? "1 pareja" : `${count} parejas`);

export default async function PairsPage({ params, searchParams }: PageProps<"/torneos/[slug]/parejas">) {
  const [{ slug }, { categoria }] = await Promise.all([params, searchParams]);
  const [tournament, user] = await Promise.all([getTournamentBySlug(slug), getSessionUser()]);
  if (!tournament) notFound();
  const [allCategories, pairs] = await Promise.all([
    listDrawCategories(tournament.id),
    listConfirmedPairs(tournament.id, user !== null),
  ]);
  const categories = allCategories
    .map((category) => ({ ...category, pairs: pairs.filter(({ categoryId }) => categoryId === category.id) }))
    .filter((category) => category.pairs.length > 0);
  const selected = categories.find((category) => category.slug === categoria) ?? categories[0];
  const pathOf = (category: string) => `/torneos/${slug}/parejas?categoria=${category}`;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 md:px-6 md:py-12">
      <Link href={`/torneos/${slug}`} className="text-sm text-blue underline underline-offset-4">
        {tournament.name}
      </Link>
      <h1 className="headline mt-2 text-6xl md:text-7xl">Parejas</h1>
      {selected ? (
        <>
          <div className="mt-6">
            <CategoryTabs
              current={selected.slug}
              items={categories.map((category) => ({
                slug: category.slug,
                label: category.shortName,
                href: pathOf(category.slug),
                note: countText(category.pairs.length),
              }))}
            />
          </div>
          <h2 className="title mt-8 text-3xl">{selected.name}</h2>
          <PairList className="mt-4" pairs={selected.pairs} />
          <p className="mt-5 text-sm text-muted-foreground">
            {user ? (
              "Pulsa en un nombre para ver el historial del jugador."
            ) : (
              <>
                <Link
                  href={`/acceso?next=${encodeURIComponent(pathOf(selected.slug))}`}
                  className="text-blue underline underline-offset-4"
                >
                  Entra con tu cuenta
                </Link>{" "}
                para ver el historial de cada jugador.
              </>
            )}
          </p>
        </>
      ) : (
        <EmptyState
          className="mt-8"
          title="Todavía no hay parejas"
          description="Aquí aparecerán las parejas inscritas en cada categoría."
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
