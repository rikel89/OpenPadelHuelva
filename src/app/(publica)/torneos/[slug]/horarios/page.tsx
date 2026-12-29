import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CategoryTabs } from "@/components/category-tabs";
import { LiveUpdates } from "@/components/live-updates";
import { DaySchedule } from "@/components/schedule/day-schedule";
import { LinkTabs } from "@/components/schedule/link-tabs";
import { EmptyState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { formatWeekday, today } from "@/lib/dates";
import { liveUpdates } from "@/modules/competition/live";
import { getPublicSchedule } from "@/modules/competition/schedule-queries";
import { getTournamentBySlug } from "@/modules/tournaments/queries";

export async function generateMetadata({ params }: PageProps<"/torneos/[slug]/horarios">): Promise<Metadata> {
  const tournament = await getTournamentBySlug((await params).slug);
  return { title: tournament ? `Horarios de ${tournament.name}` : "Torneo no encontrado" };
}

export default async function SchedulePage({ params, searchParams }: PageProps<"/torneos/[slug]/horarios">) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const tournament = await getTournamentBySlug(slug);
  if (!tournament) notFound();
  const items = await getPublicSchedule(tournament.id);

  const days = [...new Set(items.map((item) => item.day!))];
  const now = today();
  const categories = [...new Map(items.map(({ category }) => [category.slug, category])).values()].sort(
    (a, b) => a.order - b.order,
  );
  const category = categories.find((item) => item.slug === query.categoria);
  // Sin elegir día: hoy, el siguiente con partidos o, si ya ha terminado, el último.
  const playing = days.filter((value) => items.some((item) => item.day === value && (!category || item.category.slug === category.slug)));
  const day = days.find((value) => value === query.dia) ?? playing.find((value) => value >= now) ?? playing.at(-1);
  const visible = items.filter((item) => item.day === day && (!category || item.category.slug === category.slug));
  const href = (nextDay?: string, nextCategory?: string) =>
    `/torneos/${slug}/horarios?${new URLSearchParams({
      ...(nextDay && { dia: nextDay }),
      ...(nextCategory && { categoria: nextCategory }),
    })}`;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 md:px-6 md:py-12">
      <Link href={`/torneos/${slug}`} className="text-sm text-blue underline underline-offset-4">
        {tournament.name}
      </Link>
      <h1 className="headline mt-2 text-6xl md:text-7xl">Horarios</h1>
      <LiveUpdates {...liveUpdates([tournament])} className="mt-4" />
      {items.length > 0 ? (
        <>
          <div className="mt-6 grid gap-4">
            <LinkTabs
              label="Elegir día"
              current={day!}
              items={days.map((value) => ({ key: value, label: formatWeekday(value), href: href(value, category?.slug) }))}
            />
            {categories.length > 1 && (
              <CategoryTabs
                current={category?.slug ?? ""}
                items={[
                  { slug: "", label: "Todas", href: href(day) },
                  ...categories.map((item) => ({
                    slug: item.slug,
                    label: item.shortName,
                    href: href(day, item.slug),
                  })),
                ]}
              />
            )}
          </div>
          <div className="mt-8">
            {visible.length > 0 ? (
              <DaySchedule items={visible} />
            ) : (
              <EmptyState title="Sin partidos" description="Esta categoría no juega este día." />
            )}
          </div>
        </>
      ) : (
        <EmptyState
          className="mt-8"
          title="Todavía no hay horarios"
          description="La organización los publicará aquí cuando asigne las horas y las pistas."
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
