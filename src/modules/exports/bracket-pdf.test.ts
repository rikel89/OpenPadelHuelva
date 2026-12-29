import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applyResult, resolveBracket, type MatchResult, type MatchState } from "@/modules/competition/bracket";
import { buildMatches, drawEntries } from "@/modules/competition/draw";
import { layoutBracket } from "./bracket-layout";
import { renderBracketPdf } from "./bracket-pdf";

/** Cuadro sorteado; `play` anota tantos partidos como se pida, siempre gana la primera pareja. */
function bracket(pairs: number, { byeLosers = true, play = 0, consolation = true } = {}): MatchState[] {
  let id = 0;
  const entries = drawEntries(Array.from({ length: pairs }, (_, i) => `p${i}`), "semilla");
  const nodes = buildMatches(entries, { consolation, byeLosers }, () => `m${id++}`);
  const results = new Map<string, MatchResult>();
  for (let i = 0; i < play; i++) {
    const next = resolveBracket(nodes, results).find(({ status }) => status === "ready");
    if (next?.a.kind !== "pair" || next.b.kind !== "pair") break;
    const result: MatchResult = {
      pairA: next.a.id, pairB: next.b.id, winnerId: next.a.id, loserContinues: true,
      outcome: i === 2 ? "walkover" : "played",
      sets: i === 2 ? [] : [{ a: 6, b: 4 }, { a: 3, b: 6 }, { a: 7, b: 5 }],
    };
    applyResult(nodes, results, next.node.id, result);
    results.set(next.node.id, result);
  }
  return resolveBracket(nodes, results);
}

describe("disposición del cuadro", () => {
  it("pone la primera ronda en el centro, la consolación a la izquierda y el absoluto a la derecha", () => {
    const { columns, rows, champions } = layoutBracket(bracket(8));
    expect(rows).toBe(4);
    expect(columns.map(({ title }) => title)).toEqual([
      "Campeones", "Final", "Semifinales", "Cuartos", "Semifinales", "Final", "Campeones",
    ]);
    expect(champions.map(({ column, y }) => [column, y])).toEqual([[6, 2], [0, 2]]);
  });

  it("centra cada partido entre los dos de los que salen sus parejas", () => {
    const { matches, lines } = layoutBracket(bracket(16));
    for (const { column, y } of matches) {
      const sources = lines.filter(({ to }) => to.column === column && to.y === y);
      if (sources.length === 0) continue;
      expect(sources).toHaveLength(2);
      expect((sources[0].from.y + sources[1].from.y) / 2).toBe(y);
    }
  });

  it("no une con la consolación a quien no puede llegar a ella", () => {
    const toConsolation = (byeLosers: boolean) => {
      const { columns, lines } = layoutBracket(bracket(12, { byeLosers }));
      const center = columns.findIndex(({ bracket }) => bracket === null);
      return lines.filter(({ from, to }) => from.column === center && to.column < center).length;
    };
    expect(toConsolation(true)).toBe(8);
    expect(toConsolation(false)).toBe(4);
  });

  it("sin consolación empieza por la primera ronda", () => {
    const { columns, champions } = layoutBracket(bracket(8, { consolation: false }));
    expect(columns[0].title).toBe("Cuartos");
    expect(champions).toHaveLength(1);
  });
});

it("genera un PDF con una página por cuadro", async () => {
  const pairs = new Map(Array.from({ length: 16 }, (_, i) => [`p${i}`, `Jesús R. / ${i % 3 ? "David M." : "María de los Ángeles V."}`]));
  const page = (category: string, states: MatchState[], court = "Pista 1") => ({
    category, states, isDraft: category === "Tercera",
    schedule: new Map(states.map(({ node }) => [node.id, { at: "2027-01-23T11:00:00Z", court }])),
  });
  const pdf = await renderBracketPdf({
    tournament: "Torneo de prueba",
    subtitle: "23/01/2027 a 24/01/2027, Club de prueba",
    sponsors: ["Patrocinador"],
    url: "https://ejemplo.invalid/torneos/prueba/cuadros",
    pairs,
    generatedAt: new Date("2027-01-20T10:00:00Z"),
    pages: [
      page("Quinta masculina", bracket(8, { play: 9 })),
      page("Cuarta masculina", bracket(12, { play: 7 })),
      page("Tercera", bracket(16, { play: 40 })),
      page("Segunda", bracket(16), "Pista Central"),
      page("Cuarta", bracket(16, { play: 21 }), "Pista Central"),
      page("Primera", bracket(8), "Pista Central"),
    ],
  });
  expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  expect(pdf.toString("latin1").match(/\/Type \/Page\b/g)).toHaveLength(6);
  if (process.env.PDF_OUT) writeFileSync(process.env.PDF_OUT, pdf);
});
