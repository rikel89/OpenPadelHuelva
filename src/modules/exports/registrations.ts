import type { Cell, SheetData } from "write-excel-file/node";
import { formatDate, formatDateTime } from "@/lib/dates";
import type { Database } from "@/lib/supabase/database.types";
import { REGISTRATION_STATUS } from "@/modules/labels";

type Enums = Database["public"]["Enums"];

/** Inscripción con los datos que necesitan los listados de la organización. */
export type ExportRow = {
  reference: string;
  category: string;
  status: Enums["registration_status"];
  priceCents: number;
  createdAt: string;
  notes: string | null;
  players: { firstName: string; lastName: string; phone: string; email: string }[];
  payments: {
    status: Enums["payment_status"];
    method: Enums["payment_method"];
    amountCents: number;
    refundedCents: number;
    paidAt: string | null;
  }[];
};

export type Sheet = { sheet: string; data: SheetData; columns: { width: number }[]; stickyRowsCount: number };

const EUROS = '#,##0.00 "€"';
const METHOD: Record<Enums["payment_method"], string> = { manual: "En el torneo", stripe: "En línea" };

const header = (titles: string[]): Cell[] =>
  titles.map((value) => ({ value, type: String, fontWeight: "bold", color: "#FFFFFF", backgroundColor: "#003D91" }));
// Siempre como texto: Excel no lo interpreta como fórmula ni como número.
const text = (value: string | null | undefined): Cell => (value ? { value, type: String } : null);
const euros = (cents: number, bold = false): Cell => ({
  value: cents / 100,
  type: Number,
  format: EUROS,
  ...(bold && { fontWeight: "bold" as const }),
});
const total = (value: string | number): Cell =>
  typeof value === "number"
    ? { value, type: Number, fontWeight: "bold" }
    : { value, type: String, fontWeight: "bold" };

/** Cobrado, sin lo devuelto, y lo que falta. Solo debe dinero quien sigue inscrito. */
export function balance({ status, priceCents, payments }: ExportRow) {
  const received = payments.filter((p) => p.status === "succeeded" || p.status === "partially_refunded");
  const paid = received.reduce((sum, p) => sum + p.amountCents - p.refundedCents, 0);
  return { paid, due: status === "confirmed" && received.length === 0 ? priceCents : 0, received };
}

export type CategoryBalance = { category: string; pairs: number; paidPairs: number; paid: number; due: number };

/** Cobros por categoría, en el orden en que llegan las inscripciones. */
export function balanceByCategory(rows: readonly ExportRow[]): CategoryBalance[] {
  const categories = new Map<string, CategoryBalance>();
  for (const row of rows) {
    const entry = categories.get(row.category) ?? { category: row.category, pairs: 0, paidPairs: 0, paid: 0, due: 0 };
    const { paid, due, received } = balance(row);
    if (row.status === "confirmed") {
      entry.pairs += 1;
      if (received.length > 0) entry.paidPairs += 1;
    }
    entry.paid += paid;
    entry.due += due;
    categories.set(row.category, entry);
  }
  return [...categories.values()];
}

/** Inscritos con sus datos de contacto. */
export function registrationSheets(rows: readonly ExportRow[]): Sheet[] {
  return [
    {
      sheet: "Inscritos",
      stickyRowsCount: 1,
      columns: [15, 24, 12, 12, 16, 24, 16, 30, 16, 24, 16, 30, 18, 40].map((width) => ({ width })),
      data: [
        header([
          "Referencia", "Categoría", "Estado", "Pagada",
          "Nombre 1", "Apellidos 1", "Teléfono 1", "Correo 1",
          "Nombre 2", "Apellidos 2", "Teléfono 2", "Correo 2",
          "Fecha de inscripción", "Observaciones",
        ]),
        ...rows.map((row) => [
          text(row.reference),
          text(row.category),
          text(REGISTRATION_STATUS[row.status].text),
          text(balance(row).received.length > 0 ? "Sí" : "No"),
          ...[0, 1].flatMap((index) => {
            const player = row.players[index];
            return [text(player?.firstName), text(player?.lastName), text(player?.phone), text(player?.email)];
          }),
          text(formatDateTime(row.createdAt)),
          text(row.notes),
        ]),
      ],
    },
  ];
}

/** Información económica, sin teléfonos ni correos. */
export function paymentSheets(rows: readonly ExportRow[]): Sheet[] {
  const summary = balanceByCategory(rows);
  const sum = (key: "pairs" | "paidPairs" | "paid" | "due") => summary.reduce((acc, row) => acc + row[key], 0);
  return [
    {
      sheet: "Resumen",
      stickyRowsCount: 1,
      columns: [28, 20, 20, 14, 14].map((width) => ({ width })),
      data: [
        header(["Categoría", "Parejas confirmadas", "Parejas que han pagado", "Cobrado", "Por cobrar"]),
        ...summary.map((row) => [
          text(row.category),
          { value: row.pairs, type: Number },
          { value: row.paidPairs, type: Number },
          euros(row.paid),
          euros(row.due),
        ]),
        [total("Total"), total(sum("pairs")), total(sum("paidPairs")), euros(sum("paid"), true), euros(sum("due"), true)],
      ],
    },
    {
      sheet: "Detalle",
      stickyRowsCount: 1,
      columns: [15, 24, 46, 14, 12, 12, 12, 16, 16].map((width) => ({ width })),
      data: [
        header([
          "Referencia", "Categoría", "Pareja", "Estado", "Precio", "Cobrado", "Por cobrar", "Forma de cobro", "Fecha de cobro",
        ]),
        ...rows.map((row) => {
          const { paid, due, received } = balance(row);
          return [
            text(row.reference),
            text(row.category),
            text(row.players.map(({ firstName, lastName }) => `${firstName} ${lastName}`).join(" / ")),
            text(REGISTRATION_STATUS[row.status].text),
            euros(row.priceCents),
            euros(paid),
            euros(due),
            text(received.map(({ method }) => METHOD[method]).join(", ")),
            text(received.map(({ paidAt }) => (paidAt ? formatDate(paidAt) : "")).filter(Boolean).join(", ")),
          ];
        }),
      ],
    },
  ];
}
