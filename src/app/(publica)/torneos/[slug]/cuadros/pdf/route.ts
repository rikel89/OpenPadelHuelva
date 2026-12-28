import type { NextRequest } from "next/server";
import { formatDateRange } from "@/lib/dates";
import { getPublicEnv } from "@/lib/env";
import { getDraw, listDrawCategories } from "@/modules/competition/queries";
import { renderBracketPdf } from "@/modules/exports/bracket-pdf";
import { download, PDF } from "@/modules/exports/download";
import { getTournamentBySlug, getVisiblePairs } from "@/modules/tournaments/queries";

const notFound = () => new Response("No hay ningún cuadro que descargar.", { status: 404 });

/**
 * Cuadros publicados en PDF: el de `categoria` o, sin ella, todos los del torneo.
 * Con `borrador=1` sale el borrador de la categoría, que RLS solo deja leer a administración.
 */
export async function GET(request: NextRequest, { params }: RouteContext<"/torneos/[slug]/cuadros/pdf">) {
  const { slug } = await params;
  const category = request.nextUrl.searchParams.get("categoria");
  const wantsDraft = request.nextUrl.searchParams.get("borrador") === "1";
  const tournament = await getTournamentBySlug(slug);
  if (!tournament) return notFound();

  const categories = (await listDrawCategories(tournament.id)).filter(
    (item) => category === null || item.slug === category,
  );
  const [pairs, pages] = await Promise.all([
    getVisiblePairs(tournament.id),
    Promise.all(
      categories.map(async (item) => {
        const drawId = wantsDraft ? item.draftId : item.publishedId;
        const draw = drawId ? await getDraw(drawId) : null;
        return draw && {
          category: item.name,
          isDraft: draw.status === "draft",
          states: draw.states,
          schedule: draw.schedule,
        };
      }),
    ),
  ]);
  const found = pages.filter((page) => page !== null);
  if (found.length === 0) return notFound();

  const pdf = await renderBracketPdf({
    tournament: tournament.name,
    subtitle: [formatDateRange(tournament.starts_on, tournament.ends_on), tournament.clubs?.name]
      .filter(Boolean)
      .join(", "),
    sponsors: tournament.tournament_sponsors
      .sort((a, b) => a.sort_order - b.sort_order)
      .map(({ sponsors }) => sponsors.name),
    url: `${getPublicEnv().NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")}/torneos/${slug}/cuadros`,
    pairs,
    pages: found,
    generatedAt: new Date(),
  });
  const name = ["cuadro", slug, category && categories[0].slug, wantsDraft && "borrador"].filter(Boolean).join("-");
  return download(pdf, `${name}.pdf`, PDF);
}
