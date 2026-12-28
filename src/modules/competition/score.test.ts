import { describe, expect, it } from "vitest";
import { formatSets, matchWinner, type Scoring } from "./score";

const sets = (text: string) =>
  text.split(" ").map((set) => {
    const [a, b] = set.split("-").map(Number);
    return { a, b };
  });
const withTiebreak: Scoring = { setsToWin: 2, gamesPerSet: 6, finalSet: "super_tiebreak" };
const fullSets: Scoring = { ...withTiebreak, finalSet: "full_set" };

describe("marcador", () => {
  it.each([
    ["6-4 6-4", 1],
    ["4-6 6-7", 2],
    ["6-4 3-6 10-7", 1],
    ["6-4 3-6 11-13", 2],
    ["7-5 6-7 10-8", 1],
  ])("con súper tie-break, %s lo gana la pareja %i", (score, winner) => {
    expect(matchWinner(sets(score), withTiebreak)).toBe(winner);
  });

  it.each([
    ["6-5 6-4", "El set 1 no puede acabar 6-5"],
    ["8-6 6-4", "El set 1 no puede acabar 8-6"],
    ["6-6", "empate"],
    ["6-4", "Falta algún set"],
    ["6-4 6-4 10-2", "El set 3 sobra"],
    ["6-4 4-6 6-4", "súper tie-break"],
    ["6-4 4-6 12-9", "súper tie-break"],
    ["6-4 4-6 10-9", "súper tie-break"],
  ])("con súper tie-break, rechaza %s", (score, message) => {
    expect(matchWinner(sets(score), withTiebreak)).toEqual({ error: expect.stringContaining(message) });
  });

  it("con tres sets completos, el tercero también es a 6 juegos", () => {
    expect(matchWinner(sets("6-4 4-6 7-5"), fullSets)).toBe(1);
    expect(matchWinner(sets("6-4 4-6 10-7"), fullSets)).toHaveProperty("error");
  });

  it("a un solo set, ese set no es un súper tie-break", () => {
    expect(matchWinner(sets("9-7"), { setsToWin: 1, gamesPerSet: 9, finalSet: "super_tiebreak" })).toBe(1);
  });

  it("sin formato decidido, basta con que alguien gane más sets", () => {
    expect(matchWinner(sets("9-8"))).toBe(1);
    expect(matchWinner(sets("6-4 3-6 10-7"))).toBe(1);
    expect(matchWinner(sets("6-4 4-6"))).toHaveProperty("error");
    expect(matchWinner([])).toHaveProperty("error");
  });

  it("se escribe como en el acta", () => expect(formatSets(sets("6-4 3-6 10-7"))).toBe("6-4 3-6 10-7"));
});
