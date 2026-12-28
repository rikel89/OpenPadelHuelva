import { describe, expect, it } from "vitest";
import { applyResult, champion, resolveBracket, type MatchNode, type MatchResult, type MatchState } from "./bracket";
import { bracketSize, buildMatches, drawEntries, hasByes, swapEntries } from "./draw";

const pairs = (n: number) => Array.from({ length: n }, (_, i) => `p${String(i + 1).padStart(2, "0")}`);
const ids = () => {
  let n = 0;
  return () => `m${++n}`;
};
const inOrder = (n: number, byeLosers = true) =>
  buildMatches(
    drawEntries(pairs(n), "x").map((entry, i) => ({ ...entry, registrationId: pairs(n)[i] })),
    { consolation: true, byeLosers },
    ids(),
  );

/** Juega el partido indicado y devuelve los resultados con uno más. */
function play(
  nodes: MatchNode[],
  results: Map<string, MatchResult>,
  matchId: string,
  winner: 1 | 2 = 1,
  changes: Partial<MatchResult> = {},
) {
  const state = resolveBracket(nodes, results).find(({ node }) => node.id === matchId)!;
  if (state.a.kind !== "pair" || state.b.kind !== "pair") throw new Error("Partido sin parejas");
  const result: MatchResult = {
    pairA: state.a.id,
    pairB: state.b.id,
    winnerId: winner === 1 ? state.a.id : state.b.id,
    outcome: "played",
    sets: [{ a: 6, b: 4 }, { a: 6, b: 4 }],
    loserContinues: true,
    ...changes,
  };
  return new Map(results).set(matchId, result);
}
const at = (states: MatchState[], bracket: string, round: number, position: number) =>
  states.find(({ node }) => node.bracket === bracket && node.round === round && node.position === position)!;
const idAt = (nodes: MatchNode[], bracket: string, round: number, position: number) =>
  nodes.find((n) => n.bracket === bracket && n.round === round && n.position === position)!.id;
const teams = ({ a, b }: MatchState) => [a, b].map((slot) => (slot.kind === "pair" ? slot.id : slot.kind));

function playAll(nodes: MatchNode[], random: () => number) {
  let results = new Map<string, MatchResult>();
  for (;;) {
    const ready = resolveBracket(nodes, results).find(({ status }) => status === "ready");
    if (!ready) return resolveBracket(nodes, results);
    results = play(nodes, results, ready.node.id, random() < 0.5 ? 1 : 2);
  }
}

describe("sorteo", () => {
  it("la misma semilla repite el sorteo, sin importar el orden de inscripción", () => {
    const draw = drawEntries(pairs(12), "semilla");
    expect(drawEntries(pairs(12).reverse(), "semilla")).toEqual(draw);
    expect(drawEntries(pairs(12), "otra")).not.toEqual(draw);
  });

  it("coloca a todas las parejas una vez y nunca enfrenta dos pases sin rival", () => {
    for (let n = 2; n <= 33; n++) {
      const entries = drawEntries(pairs(n), `s${n}`);
      const lines = new Set(entries.map(({ position }) => position));
      expect(new Set(entries.map(({ registrationId }) => registrationId)).size).toBe(n);
      expect(lines.size).toBe(n);
      for (let line = 1; line <= bracketSize(n); line += 2) {
        expect(lines.has(line) || lines.has(line + 1)).toBe(true);
      }
    }
    expect([8, 9, 12, 16].map(hasByes)).toEqual([false, true, true, false]);
  });

  it("reparte los pases sin rival entre las cuatro zonas del cuadro", () => {
    const lines = new Set(drawEntries(pairs(12), "x").map(({ position }) => position));
    for (const quarter of [0, 1, 2, 3]) {
      expect([1, 2, 3, 4].filter((i) => !lines.has(quarter * 4 + i))).toHaveLength(1);
    }
  });

  it("todas las parejas tienen las mismas opciones en cada línea", () => {
    const draws = 8000;
    const seen = new Map<string, number>();
    for (let i = 0; i < draws; i++) {
      for (const { registrationId, position } of drawEntries(pairs(8), `sorteo-${i}`)) {
        const key = `${registrationId}@${position}`;
        seen.set(key, (seen.get(key) ?? 0) + 1);
      }
    }
    expect(seen.size).toBe(64);
    // Lo esperado es 1000 por casilla, con una desviación típica de 30.
    for (const times of seen.values()) expect(Math.abs(times - 1000)).toBeLessThan(150);
  });

  it("el ajuste manual solo intercambia a las dos parejas elegidas", () => {
    const entries = drawEntries(pairs(9), "x");
    const [one, two] = [entries[0], entries[5]];
    const swapped = swapEntries(entries, one.registrationId, two.registrationId);
    expect(swapped[0]).toEqual({ registrationId: two.registrationId, position: one.position });
    expect(swapped[5]).toEqual({ registrationId: one.registrationId, position: two.position });
    expect(swapped.filter((_, i) => i !== 0 && i !== 5)).toEqual(entries.filter((_, i) => i !== 0 && i !== 5));
  });
});

describe("cuadro de 8 parejas, como el de la empresa", () => {
  const nodes = inOrder(8);

  it("tiene cuartos, semifinales y final, más semifinales y final de consolación", () => {
    const count = (bracket: string) => nodes.filter((n) => n.bracket === bracket).length;
    expect([count("main"), count("consolation")]).toEqual([7, 3]);
  });

  it("quien pierde en cuartos juega las semifinales de consolación contra el del cruce vecino", () => {
    let results = new Map<string, MatchResult>();
    for (const position of [1, 2, 3, 4]) results = play(nodes, results, idAt(nodes, "main", 1, position));
    const states = resolveBracket(nodes, results);
    expect(teams(at(states, "main", 2, 1))).toEqual(["p01", "p03"]);
    expect(teams(at(states, "consolation", 1, 1))).toEqual(["p02", "p04"]);
    expect(teams(at(states, "consolation", 1, 2))).toEqual(["p06", "p08"]);
    // Perder en semifinales ya no da acceso a consolación.
    expect(at(states, "main", 2, 1).consolationFor).toEqual([]);
  });

  it("si la organización lo decide, quien no se presenta no sigue en consolación", () => {
    let results = play(nodes, new Map(), idAt(nodes, "main", 1, 1), 1, {
      outcome: "walkover",
      sets: [],
      loserContinues: false,
    });
    results = play(nodes, results, idAt(nodes, "main", 1, 2));
    const semifinal = at(resolveBracket(nodes, results), "consolation", 1, 1);
    expect(semifinal).toMatchObject({ status: "bye", winnerId: "p04" });
  });
});

describe("pases sin rival", () => {
  // Con 12 parejas en orden: p01 pasa sin jugar y espera al ganador de p02 y p03.
  it("quien pasa sin rival y pierde su primer partido va a consolación si la regla lo dice", () => {
    const nodes = inOrder(12);
    let results = play(nodes, new Map(), idAt(nodes, "main", 1, 2));
    const second = at(resolveBracket(nodes, results), "main", 2, 1);
    expect(teams(second)).toEqual(["p01", "p02"]);
    expect(second.consolationFor).toEqual(["p01"]);
    results = play(nodes, results, idAt(nodes, "main", 2, 1), 2);
    expect(teams(at(resolveBracket(nodes, results), "consolation", 1, 1))).toEqual(["p01", "p03"]);
  });

  it("quien ya ganó un partido no baja, y su rival de primera ronda pasa sin jugar", () => {
    const nodes = inOrder(12);
    let results = play(nodes, new Map(), idAt(nodes, "main", 1, 2));
    results = play(nodes, results, idAt(nodes, "main", 2, 1), 1);
    expect(at(resolveBracket(nodes, results), "consolation", 1, 1)).toMatchObject({
      status: "bye",
      winnerId: "p03",
    });
  });

  it("si la regla dice que no, solo bajan los de primera ronda", () => {
    const nodes = inOrder(12, false);
    let results = play(nodes, new Map(), idAt(nodes, "main", 1, 2));
    results = play(nodes, results, idAt(nodes, "main", 2, 1), 2);
    const states = resolveBracket(nodes, results);
    expect(at(states, "consolation", 1, 1)).toMatchObject({ status: "bye", winnerId: "p03" });
    // Con 9 parejas solo perdería una en primera ronda: no hay consolación que jugar.
    expect(inOrder(9, false).some(({ bracket }) => bracket === "consolation")).toBe(false);
  });
});

describe("cualquier número de parejas", () => {
  it("siempre acaba con un campeón, y a consolación llegan justo quienes deben", () => {
    let seed = 1;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let n = 2; n <= 33; n++) {
      for (const byeLosers of [true, false]) {
        const nodes = buildMatches(drawEntries(pairs(n), `t${n}`), { consolation: true, byeLosers }, ids());
        const states = playAll(nodes, random);
        expect(states.every(({ status }) => status !== "pending")).toBe(true);
        expect(champion(states, "main")).not.toBeNull();

        const main = states.filter(({ node }) => node.bracket === "main");
        const played = main.filter(({ status }) => status === "finished");
        expect(played).toHaveLength(n - 1);

        const wonOnce = new Set(played.map(({ winnerId }) => winnerId));
        const lostFirst = pairs(n).filter((id) => !wonOnce.has(id));
        const lostRoundOne = played.filter(({ node }) => node.round === 1).flatMap(teams).filter((id) => !wonOnce.has(id));
        const expected = byeLosers ? lostFirst : lostRoundOne;
        const consolation = states.filter(({ node }) => node.bracket === "consolation");
        const arrived = new Set(consolation.flatMap(teams).filter((id) => id.startsWith("p")));
        if (consolation.length === 0) expect(n < 4 || expected.length < 2).toBe(true);
        else {
          expect([...arrived].sort()).toEqual([...expected].sort());
          expect(champion(states, "consolation")).not.toBeNull();
          expect(consolation.filter(({ status }) => status === "finished")).toHaveLength(expected.length - 1);
        }
      }
    }
  });
});

describe("corregir resultados", () => {
  const nodes = inOrder(8);
  let results = new Map<string, MatchResult>();
  for (const position of [1, 2, 3, 4]) results = play(nodes, results, idAt(nodes, "main", 1, position));
  results = play(nodes, results, idAt(nodes, "main", 2, 1));
  results = play(nodes, results, idAt(nodes, "main", 2, 2));
  results = play(nodes, results, idAt(nodes, "main", 3, 1));
  results = play(nodes, results, idAt(nodes, "consolation", 1, 1));
  const first = idAt(nodes, "main", 1, 1);

  it("cambiar solo el marcador no afecta a los demás partidos", () => {
    const fixed = { ...results.get(first)!, sets: [{ a: 7, b: 5 }, { a: 6, b: 0 }] };
    expect(applyResult(nodes, results, first, fixed).invalidated).toEqual([]);
  });

  it("cambiar el ganador avisa de los partidos cuyo cruce cambia, y no toca el resto", () => {
    const { states, invalidated } = applyResult(nodes, results, first, { ...results.get(first)!, winnerId: "p02" });
    expect(invalidated).toEqual([
      idAt(nodes, "main", 2, 1),
      idAt(nodes, "main", 3, 1),
      idAt(nodes, "consolation", 1, 1),
    ]);
    expect(at(states, "main", 2, 2).status).toBe("finished");
    expect(teams(at(states, "main", 2, 1))).toEqual(["p02", "p03"]);
    expect(teams(at(states, "consolation", 1, 1))).toEqual(["p01", "p04"]);
  });

  it("borrar un resultado deja pendientes los partidos que dependían de él", () => {
    const { states, invalidated } = applyResult(nodes, results, first, null);
    expect(invalidated).toHaveLength(3);
    expect(at(states, "main", 1, 1).status).toBe("ready");
    expect(at(states, "main", 2, 1).status).toBe("pending");
  });

  it("no admite resultados de un partido sin rivales ni de otro cruce", () => {
    const semifinal = idAt(nodes, "main", 2, 1);
    expect(() => applyResult(nodes, new Map(), semifinal, results.get(semifinal)!)).toThrow("todavía no");
    expect(() => applyResult(nodes, results, first, results.get(semifinal)!)).toThrow("no corresponde");
  });
});
