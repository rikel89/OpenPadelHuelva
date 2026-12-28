import { expect, it } from "vitest";
import { ageOn, formatDate, formatDateRange, formatDateTime, fromLocalInput, toLocalInput } from "./dates";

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
