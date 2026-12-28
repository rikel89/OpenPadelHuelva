import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import writeExcelFile from "write-excel-file/node";
import { listExportRows } from "@/modules/admin/queries";
import { requireAdmin } from "@/modules/auth/session";
import { download, XLSX } from "@/modules/exports/download";
import { paymentSheets, registrationSheets } from "@/modules/exports/registrations";
import { getTournamentBySlug } from "@/modules/tournaments/queries";

const LISTS = { inscritos: registrationSheets, cobros: paymentSheets };

/** Listados del torneo en Excel. Incluyen datos personales: solo administración. */
export async function GET(request: NextRequest) {
  await requireAdmin("/admin/inscripciones");
  const { searchParams } = request.nextUrl;
  const list = searchParams.get("lista");
  const tournament = await getTournamentBySlug(searchParams.get("torneo") ?? "");
  if (!tournament || (list !== "inscritos" && list !== "cobros")) {
    redirect("/admin/inscripciones");
  }
  const sheets = LISTS[list](await listExportRows(tournament.id));
  return download(await writeExcelFile(sheets).toBuffer(), `${list}-${tournament.slug}.xlsx`, XLSX);
}
