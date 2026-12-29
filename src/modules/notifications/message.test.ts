import { describe, expect, it } from "vitest";
import { contactPhones } from "./contact";
import { renderEmail, type EmailKind } from "./message";

const registration = {
  tournament: {
    name: "Torneo de Enero", slug: "torneo-de-enero", starts_on: "2027-01-23", ends_on: "2027-01-24",
    club: "Club Demo", city: "Huelva",
  },
  category: "Quinta masculina",
  reference: "OPT-1234",
  price_cents: 4000,
  partner: "David M.",
};
const match = {
  bracket: "main", round: 1, total_rounds: 3, position: 2,
  at: "2027-01-23T11:00:00+00:00", court: "Pista 2", rival: "Raúl L. / Javier T.",
};
const previous = { at: "2027-01-23T10:00:00+00:00", court: "Pista 1" };
const render = (kind: EmailKind, payload: unknown, firstName = "Jesús") =>
  renderEmail({ kind, payload, firstName }, "https://ejemplo.test");

describe("correos", () => {
  it("la confirmación lleva referencia, importe y acceso individual", () => {
    const { subject, text, html } = render("registration_confirmed", registration);
    expect(subject).toBe("Inscripción confirmada: Torneo de Enero");
    for (const piece of ["David M.", "OPT-1234", "40,00", "23/01/2027 a 24/01/2027", "https://ejemplo.test/mi"]) {
      expect(text).toContain(piece);
    }
    expect(html).toContain('href="https://ejemplo.test/mi"');
    expect(render("registration_confirmed", { ...registration, price_cents: 0 }).text).not.toContain("Pago");
  });

  it("a quien inscribió su pareja le dice quién ha sido y de dónde salen sus datos", () => {
    const partner = render("registration_confirmed", { ...registration, registered_by: "David M." });
    expect(partner.text).toContain("Te ha inscrito David M.");
    const self = render("registration_confirmed", { ...registration, registered_by: null });
    expect(self.text).not.toContain("Te ha inscrito");
    for (const { text, html } of [partner, self]) {
      expect(text).toContain("https://ejemplo.test/privacidad");
      expect(html).toContain('href="https://ejemplo.test/privacidad"');
    }
  });

  it("todos llevan los teléfonos de contacto que haya configurados", () => {
    const phones = contactPhones("600 000 000, 600000001, no es un teléfono,");
    expect(phones).toEqual([
      { label: "600 000 000", href: "tel:+34600000000" },
      { label: "600 000 001", href: "tel:+34600000001" },
    ]);
    const message = { kind: "registration_cancelled" as const, payload: registration, firstName: "Ana" };
    const { text, html } = renderEmail(message, "https://ejemplo.test", phones);
    expect(text).toContain("Contacto de la organización: 600 000 000 / 600 000 001");
    expect(html).toContain('href="tel:+34600000001"');
    expect(renderEmail(message, "https://ejemplo.test", contactPhones("")).text).not.toContain("Contacto");
  });

  it("una sustitución se explica a quien entra, a quien sale y a quien sigue", () => {
    const added = render("player_added", registration).text;
    expect(added).toContain("para jugar con David M.");
    expect(added).toContain("https://ejemplo.test/privacidad");
    expect(render("player_removed", registration).text).toContain("la pareja que formabas con David M.");
    expect(render("partner_changed", { ...registration, previous_partner: "Raúl L." }).text).toContain(
      "juegas ahora con David M. en lugar de Raúl L.",
    );
  });

  it("el cuadro lleva el primer partido, en hora de Madrid", () => {
    const { text } = render("draw_published", {
      ...registration, category_slug: "quinta-masculina", match, replaces: false,
    });
    expect(text).toContain("Partido: Cuartos 2");
    expect(text).toContain("Rivales: Raúl L. / Javier T.");
    expect(text).toContain("Hora: sábado 23/01 a las 12:00");
    expect(text).toContain("/torneos/torneo-de-enero/cuadros?categoria=quinta-masculina");
  });

  it("un cambio dice lo nuevo y lo anterior, y distingue si solo cambia la pista", () => {
    const moved = render("match_changed", { ...registration, match, previous });
    expect(moved.subject).toBe("Cambio de horario: sábado 23/01 a las 12:00, Pista 2");
    expect(moved.text).toContain("Antes era: sábado 23/01 a las 11:00, Pista 1.");
    const court = render("match_changed", {
      ...registration, match, previous: { at: "2027-01-23T11:00:00Z", court: null },
    });
    expect(court.subject).toMatch(/^Cambio de pista/);
  });

  it("sin rival, hora o pista lo dice en lugar de dejar un hueco", () => {
    const { text } = render("match_scheduled", {
      ...registration, match: { ...match, rival: null, court: null }, previous: null,
    });
    expect(text).toContain("Rivales: Por decidir");
    expect(text).toContain("Pista: Por confirmar");
    const unscheduled = render("match_unscheduled", {
      ...registration, match: { ...match, at: null, court: null }, previous,
    });
    expect(unscheduled.text).toContain("Hora: Por confirmar");
    expect(unscheduled.subject).toContain("11:00");
  });

  it("un nombre malicioso no puede colar enlaces ni HTML", () => {
    const { text, html } = render("registration_confirmed", {
      ...registration, partner: 'Premio en https://malo.com/x <a href="//malo.com">aquí</a> A.',
    });
    for (const content of [text, html]) {
      expect(content).not.toContain("malo.com");
      expect(content).not.toContain("https://malo");
    }
    expect(render("registration_confirmed", { ...registration, partner: "José María O'Neill-Ruiz R." }).text)
      .toContain("José María O'Neill-Ruiz R.");
  });

  it("un cambio de fechas o de sede dice solo lo que cambia y lo que había", () => {
    const { tournament } = registration;
    const dates = render("tournament_changed", {
      tournament, previous: { ...tournament, starts_on: "2027-01-16", ends_on: "2027-01-17" },
    });
    expect(dates.subject).toBe("Cambio de fechas: Torneo de Enero");
    expect(dates.text).toContain("Antes era: 16/01/2027 a 17/01/2027.");
    expect(dates.text).toContain("Fechas: 23/01/2027 a 24/01/2027");
    const venue = render("tournament_changed", { tournament, previous: { ...tournament, club: null, city: null } });
    expect(venue.subject).toMatch(/^Cambio de sede/);
    expect(venue.text).toContain("Antes era: sede por confirmar.");
    const both = render("tournament_changed", {
      tournament: { ...tournament, club: null, city: null }, previous: { ...tournament, starts_on: "2027-01-22" },
    });
    expect(both.subject).toMatch(/^Cambio de fechas y de sede/);
    expect(both.text).toContain("Antes era: 22/01/2027 a 24/01/2027, Club Demo, Huelva.");
    expect(both.text).toContain("Sede: Por confirmar");
  });

  it("escapa los textos del torneo", () => {
    const { html } = render("tournament_cancelled", {
      tournament: { ...registration.tournament, name: "Pádel & <b>amigos</b>" },
    });
    expect(html).not.toContain("<b>");
    expect(html).toContain("&#38;");
  });
});
