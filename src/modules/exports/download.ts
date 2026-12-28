import { NextResponse } from "next/server";

export const PDF = "application/pdf";
export const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** Archivo para descargar. No se guarda en cachés: depende de quién lo pide y cambia con cada resultado. */
export function download(content: Buffer, filename: string, type: string) {
  return new NextResponse(new Uint8Array(content), {
    headers: {
      "Content-Type": type,
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
