import { expect, it } from "vitest";
import { conflictText } from "./schedule-view";
import { courtsSchema, readScheduleForm, scheduleRulesSchema } from "./schedule-form";

const A = "11111111-1111-4111-8111-111111111111";
const COURT = "22222222-2222-4222-8222-222222222222";
const days = ["2027-01-23", "2027-01-24"];

function form(fields: Record<string, string>) {
  const data = new FormData();
  data.append("matchId", A);
  for (const [name, value] of Object.entries(fields)) data.append(`${name}.${A}`, value);
  return readScheduleForm(data, days);
}

it("lee la hora de Madrid, con o sin pista, y sin hora deja el partido sin programar", () => {
  const start = Date.parse("2027-01-23T11:00:00Z");
  expect(form({ day: days[0], time: "12:00", court: COURT }).rows).toEqual([{ matchId: A, start, courtId: COURT }]);
  expect(form({ day: days[0], time: "12:00", court: "" }).rows).toEqual([{ matchId: A, start, courtId: null }]);
  expect(form({ day: days[0], time: "", court: "" }).rows).toEqual([{ matchId: A, start: null, courtId: null }]);
});

it("señala el campo que falta o no vale", () => {
  expect(Object.keys(form({ day: days[0], time: "", court: COURT }).errors)).toEqual([`time.${A}`]);
  expect(Object.keys(form({ day: "2027-02-01", time: "12:00", court: "" }).errors)).toEqual([`day.${A}`]);
  expect(Object.keys(form({ day: days[0], time: "25:00", court: "" }).errors)).toEqual([`time.${A}`]);
});

it("exige la duración y deja el descanso sin decidir si está vacío", () => {
  expect(scheduleRulesSchema.parse({ matchMinutes: "75", restMinutes: "" })).toEqual({ matchMinutes: 75, restMinutes: undefined });
  expect(scheduleRulesSchema.parse({ matchMinutes: "75", restMinutes: "0" }).restMinutes).toBe(0);
  for (const matchMinutes of ["", "5", "abc", "999"]) {
    expect(scheduleRulesSchema.safeParse({ matchMinutes, restMinutes: "" }).success).toBe(false);
  }
});

it("no admite dos pistas con el mismo nombre", () => {
  const court = (name: string) => ({ id: null, name, isActive: true });
  expect(courtsSchema.safeParse([court("Pista 1"), court("pista 1 ")]).success).toBe(false);
  expect(courtsSchema.safeParse([court("Pista 1"), court("Pista 2")]).success).toBe(true);
});

it("explica el mismo conflicto desde cada partido", () => {
  const labels = { match: (id: string) => `el partido ${id}`, player: (id: string) => id };
  const conflict = { kind: "order", severity: "error", matchIds: ["a", "b"], players: [] } as const;
  const text = (id: string) => conflictText({ ...conflict, matchIds: ["a", "b"], players: [] }, id, labels);
  expect(text("a")).toContain("el partido b");
  expect(text("b")).toContain("el partido a");
});
