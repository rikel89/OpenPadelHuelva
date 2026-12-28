import { describe, expect, it } from "vitest";
import { ageProblem, isHoldExpired, pairProblem, registrationWindow } from "./eligibility";

const window = {
  tournamentStatus: "published",
  opensAt: "2027-01-01T09:00:00Z",
  closesAt: "2027-01-20T21:00:00Z",
};

describe("plazo de inscripción", () => {
  it.each([
    ["2027-01-01T08:59:59Z", "not_open_yet"],
    ["2027-01-01T09:00:00Z", "open"],
    ["2027-01-20T20:59:59Z", "open"],
    ["2027-01-20T21:00:00Z", "closed"],
  ])("a las %s está %s", (now, expected) => {
    expect(registrationWindow(window, new Date(now))).toBe(expected);
  });

  it("no se abre en borradores ni sin fechas", () => {
    const now = new Date("2027-01-10T00:00:00Z");
    expect(registrationWindow({ ...window, tournamentStatus: "draft" }, now)).toBe("not_available");
    expect(registrationWindow({ ...window, closesAt: null }, now)).toBe("not_available");
  });
});

describe("pareja de dos personas distintas", () => {
  const ana = { email: "ana@example.com", firstName: "Ana", lastName: "García", birthDate: "1990-05-01" };

  it("rechaza el mismo correo aunque cambien las mayúsculas", () => {
    expect(pairProblem(ana, { ...ana, email: " ANA@example.com", firstName: "Eva" })).toBe("same_email");
  });

  it("rechaza a la misma persona con dos correos", () => {
    const again = { ...ana, email: "otra@example.com", firstName: "ana", lastName: "Garcia " };
    expect(pairProblem(ana, again)).toBe("same_person");
  });

  it("acepta a dos familiares con los mismos apellidos", () => {
    const sister = { ...ana, email: "eva@example.com", firstName: "Eva" };
    expect(pairProblem(ana, sister)).toBeNull();
  });
});

describe("edad", () => {
  const today = "2026-12-28";

  it("sin edad mínima decidida solo admite a mayores de edad", () => {
    expect(ageProblem("2008-12-28", today, {})).toBeNull();
    expect(ageProblem("2008-12-29", today, {})).toEqual({ minAge: 18, decided: false });
  });

  it("aplica la edad mínima que fije la organización", () => {
    expect(ageProblem("2010-12-28", today, { minAge: 16 })).toBeNull();
    expect(ageProblem("2010-12-29", today, { minAge: 16 })).toEqual({ minAge: 16, decided: true });
  });
});

describe("caducidad de la reserva", () => {
  const hold = { status: "pending_payment", hold_expires_at: "2027-01-10T10:00:00Z" };

  it("caduca en el instante indicado y solo si está sin pagar", () => {
    expect(isHoldExpired(hold, new Date("2027-01-10T09:59:59Z"))).toBe(false);
    expect(isHoldExpired(hold, new Date("2027-01-10T10:00:00Z"))).toBe(true);
    expect(isHoldExpired({ ...hold, status: "confirmed" }, new Date("2027-01-11T10:00:00Z"))).toBe(false);
  });
});
