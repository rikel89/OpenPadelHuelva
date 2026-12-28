import { expect, it } from "vitest";
import writeExcelFile from "write-excel-file/node";
import { balanceByCategory, paymentSheets, registrationSheets, type ExportRow } from "./registrations";

const row = (changes: Partial<ExportRow> = {}): ExportRow => ({
  reference: "OPT-1",
  category: "Quinta masculina",
  status: "confirmed",
  priceCents: 4000,
  createdAt: "2027-01-10T10:00:00Z",
  notes: null,
  players: [
    { firstName: "Ana", lastName: "Prueba", phone: "+34600000001", email: "a@example.com" },
    { firstName: "Eva", lastName: "Prueba", phone: "+34600000002", email: "b@example.com" },
  ],
  payments: [],
  ...changes,
});
const paid = (changes: Partial<ExportRow["payments"][number]> = {}): ExportRow["payments"] => [
  { status: "succeeded", method: "manual", amountCents: 4000, refundedCents: 0, paidAt: "2027-01-23T09:00:00Z", ...changes },
];

it("suma por categoría lo cobrado y lo pendiente", () => {
  expect(
    balanceByCategory([
      row({ payments: paid() }),
      row(),
      row({ status: "cancelled" }),
      row({ payments: paid({ status: "refunded", refundedCents: 4000 }), status: "refunded" }),
      row({ category: "Cuarta", payments: paid({ status: "partially_refunded", refundedCents: 1000 }) }),
    ]),
  ).toEqual([
    { category: "Quinta masculina", pairs: 2, paidPairs: 1, paid: 4000, due: 4000 },
    { category: "Cuarta", pairs: 1, paidPairs: 1, paid: 3000, due: 0 },
  ]);
});

it("la información económica no lleva datos de contacto", () => {
  const content = JSON.stringify(paymentSheets([row({ payments: paid() })]));
  expect(content).toContain("Ana Prueba / Eva Prueba");
  expect(content).not.toMatch(/\+34|@example/);
});

it("escribe como texto lo que Excel tomaría por una fórmula y genera archivos válidos", async () => {
  const rows = [row({ notes: "=1+1" })];
  const [{ data }] = registrationSheets(rows);
  expect(data[1]!.at(-1)).toEqual({ value: "=1+1", type: String });
  for (const sheets of [registrationSheets(rows), paymentSheets(rows)]) {
    const file = await writeExcelFile(sheets).toBuffer();
    expect(file.subarray(0, 2).toString()).toBe("PK");
  }
});
