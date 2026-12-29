import { describe, expect, it } from "vitest";
import { shiftDates } from "./shift-dates";

const enero = {
  startsOn: "2027-01-23",
  endsOn: "2027-01-24",
  opensAt: "2026-12-20T09:00",
  closesAt: "2027-01-20T23:59",
};

describe("fechas de un torneo duplicado", () => {
  it("conserva la duración, la antelación del plazo y las horas, también con cambio de hora", () => {
    expect(shiftDates(enero, "2027-06-12")).toEqual({
      startsOn: "2027-06-12",
      endsOn: "2027-06-13",
      opensAt: "2027-05-09T09:00",
      closesAt: "2027-06-09T23:59",
    });
  });

  it("deja vacío el plazo si el original no lo tenía", () => {
    expect(shiftDates({ ...enero, opensAt: "", closesAt: "" }, "2027-06-12")).toMatchObject({
      endsOn: "2027-06-13",
      opensAt: "",
      closesAt: "",
    });
  });

  it.each(["", "0002-06-12"])("no propone nada con la fecha a medias: '%s'", (startsOn) => {
    expect(shiftDates(enero, startsOn)).toEqual({ startsOn, endsOn: "", opensAt: "", closesAt: "" });
  });
});
