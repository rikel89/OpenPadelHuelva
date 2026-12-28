import { expect, it } from "vitest";
import {
  ageOn,
  daysBetween,
  dayOf,
  formatDate,
  formatDateRange,
  formatDateTime,
  formatWeekday,
  fromLocalInput,
  localToInstant,
  toLocalInput,
} from "./dates";

it("usa DD/MM/YYYY y la hora de Madrid, también en verano", () => {
  expect(formatDate("2027-01-23")).toBe("23/01/2027");
  expect(formatDate("2027-01-22T23:30:00Z")).toBe("23/01/2027");
  expect(formatDateTime("2027-07-01T10:05:00Z")).toBe("01/07/2027, 12:05");
  expect(formatDateTime("2027-01-22T23:00:00Z")).toBe("23/01/2027, 00:00");
  expect(formatDateRange("2027-01-23", "2027-01-23")).toBe("23/01/2027");
});

it("calcula la edad cumplida", () => {
  expect(ageOn("2009-01-24", "2027-01-23")).toBe(17);
  expect(ageOn("2009-01-24", "2027-01-24")).toBe(18);
});

it("lee y escribe los campos de fecha y hora en hora de Madrid", () => {
  expect(toLocalInput("2027-01-20T21:00:00Z")).toBe("2027-01-20T22:00");
  expect(toLocalInput("2027-07-01T10:05:00Z")).toBe("2027-07-01T12:05");
  expect(toLocalInput(null)).toBe("");
  expect(fromLocalInput("2027-01-20T22:00")).toBe("2027-01-20 22:00 Europe/Madrid");
});

it("convierte la hora de Madrid en un instante, en invierno, en verano y junto al cambio de hora", () => {
  const iso = (value: string) => new Date(localToInstant(value)).toISOString();
  expect(iso("2027-01-23T12:00")).toBe("2027-01-23T11:00:00.000Z");
  expect(iso("2027-07-03T12:00")).toBe("2027-07-03T10:00:00.000Z");
  expect(iso("2027-03-28T00:30")).toBe("2027-03-27T23:30:00.000Z");
  expect(iso("2027-03-28T03:30")).toBe("2027-03-28T01:30:00.000Z");
});

it("recorre y nombra los días de un torneo", () => {
  expect(daysBetween("2027-01-31", "2027-02-01")).toEqual(["2027-01-31", "2027-02-01"]);
  expect(dayOf("2027-01-22T23:30:00Z")).toBe("2027-01-23");
  expect(formatWeekday("2027-01-23")).toBe("sábado 23/01");
});
