import { z } from "zod";
import { dayOf, formatDateRange, formatTime, formatWeekday } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import type { Database } from "@/lib/supabase/database.types";
import { matchName } from "@/modules/competition/view";
import type { ContactPhone } from "./contact";

export type EmailKind = Database["public"]["Enums"]["email_kind"];

const tournamentSchema = z.object({
  name: z.string(),
  slug: z.string(),
  starts_on: z.string(),
  ends_on: z.string(),
  club: z.string().nullable(),
  city: z.string().nullable(),
});
const registrationSchema = z.object({
  tournament: tournamentSchema,
  category: z.string(),
  reference: z.string(),
  price_cents: z.number(),
  partner: z.string(),
});
const confirmationSchema = registrationSchema.extend({
  /** Quien inscribió a esta persona y aceptó por ella. Null si se inscribió por sí misma. */
  registered_by: z.string().nullish(),
});
const matchSchema = z.object({
  bracket: z.enum(["main", "consolation"]),
  round: z.number(),
  total_rounds: z.number(),
  position: z.number(),
  at: z.string().nullable(),
  court: z.string().nullable(),
  rival: z.string().nullable(),
});
const matchChangeSchema = registrationSchema.extend({
  match: matchSchema,
  previous: z.object({ at: z.string(), court: z.string().nullable() }).nullable(),
});
const tournamentChangeSchema = z.object({
  tournament: tournamentSchema,
  previous: tournamentSchema.omit({ name: true, slug: true }),
});
const drawSchema = registrationSchema.extend({
  category_slug: z.string(),
  match: matchSchema.nullable(),
  replaces: z.boolean(),
});

type Content = {
  subject: string;
  title: string;
  paragraphs: string[];
  /** Datos sueltos, como la hora o la pista. */
  facts: [label: string, value: string][];
  action: { label: string; path: string };
  /** Aclaraciones en letra pequeña. */
  notes: (string | { text: string; path: string })[];
};

/**
 * Los nombres los escribe quien inscribe y llegan al correo de otra persona. Sin puntos ni barras
 * dentro, un programa de correo no puede convertirlos en un enlace.
 */
const cleanName = (name: string) =>
  name
    .replace(/[^\p{L}\p{M}\s'’.-]/gu, " ")
    .replace(/\.(?=\S)/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
const cleanPair = (pair: string) => pair.split(" / ").map(cleanName).join(" / ");

const when = (at: string) => `${formatWeekday(dayOf(at))} a las ${formatTime(at)}`;
const whenAndWhere = ({ at, court }: { at: string; court: string | null }) =>
  court ? `${when(at)}, ${court}` : when(at);

const MY_AREA = { label: "Ver mi competición", path: "/mi" };
const SIGN_IN = "Entra con este mismo correo. Si es tu primera vez, pulsa «Crear contraseña».";

const venue = ({ club, city }: { club: string | null; city: string | null }) =>
  club && city ? `${club}, ${city}` : club;

function tournamentFacts(tournament: z.infer<typeof tournamentSchema>): Content["facts"] {
  const facts: Content["facts"] = [["Fechas", formatDateRange(tournament.starts_on, tournament.ends_on)]];
  const place = venue(tournament);
  if (place) facts.push(["Sede", place]);
  return facts;
}

function matchFacts(match: z.infer<typeof matchSchema>): Content["facts"] {
  const facts: Content["facts"] = [["Partido", matchName(match, match.total_rounds)]];
  facts.push(["Rivales", match.rival ? cleanPair(match.rival) : "Por decidir"]);
  facts.push(["Hora", match.at ? when(match.at) : "Por confirmar"]);
  if (match.at) facts.push(["Pista", match.court ?? "Por confirmar"]);
  return facts;
}

function compose(kind: EmailKind, payload: unknown): Content {
  switch (kind) {
    case "registration_confirmed": {
      const data = confirmationSchema.parse(payload);
      return {
        subject: `Inscripción confirmada: ${data.tournament.name}`,
        title: "Tenéis plaza",
        paragraphs: [
          `Tu inscripción con ${cleanName(data.partner)} en ${data.tournament.name} está confirmada.`,
          ...(data.registered_by
            ? [
                `Te ha inscrito ${cleanName(data.registered_by)}, que nos ha dado tu nombre, correo, teléfono y fecha de nacimiento y ha aceptado las condiciones por los dos.`,
              ]
            : []),
          "Te avisaremos por correo cuando se publique el cuadro y cada vez que tengas un partido con hora.",
        ],
        facts: [
          ["Categoría", data.category],
          ...tournamentFacts(data.tournament),
          ...(data.price_cents > 0
            ? [["Pago", `${formatCents(data.price_cents)} por la pareja, el día del torneo`] as [string, string]]
            : []),
          ["Referencia", data.reference],
        ],
        action: MY_AREA,
        notes: [
          SIGN_IN,
          "Si no sabías nada de esta inscripción o no puedes jugar, avisa a la organización.",
          { text: "Cómo tratamos tus datos", path: "/privacidad" },
        ],
      };
    }
    case "registration_cancelled": {
      const data = registrationSchema.parse(payload);
      return {
        subject: `Inscripción cancelada: ${data.tournament.name}`,
        title: "Inscripción cancelada",
        paragraphs: [
          `Tu inscripción con ${cleanName(data.partner)} en ${data.tournament.name} se ha cancelado y ya no ocupa plaza.`,
        ],
        facts: [
          ["Categoría", data.category],
          ["Referencia", data.reference],
        ],
        action: { label: "Ver el torneo", path: `/torneos/${data.tournament.slug}` },
        notes: ["Si no lo esperabas, consulta con la organización e indica la referencia."],
      };
    }
    case "player_added": {
      const data = registrationSchema.parse(payload);
      return {
        subject: `Juegas ${data.tournament.name}`,
        title: "Entras en una pareja",
        paragraphs: [
          `La organización te ha apuntado para jugar con ${cleanName(data.partner)} en ${data.tournament.name}, en sustitución de otra persona.`,
          "Para hacerlo ha anotado tu nombre, correo, teléfono y fecha de nacimiento, y ha aceptado las condiciones en tu nombre.",
          "Te avisaremos por correo cada vez que tengas un partido con hora.",
        ],
        facts: [["Categoría", data.category], ...tournamentFacts(data.tournament), ["Referencia", data.reference]],
        action: MY_AREA,
        notes: [
          SIGN_IN,
          "Si no sabías nada o no puedes jugar, avisa a la organización.",
          { text: "Cómo tratamos tus datos", path: "/privacidad" },
        ],
      };
    }
    case "player_removed": {
      const data = registrationSchema.parse(payload);
      return {
        subject: `Ya no juegas ${data.tournament.name} en ${data.category}`,
        title: "Otra persona juega en tu lugar",
        paragraphs: [
          `La organización te ha sustituido en la pareja que formabas con ${cleanName(data.partner)} en ${data.tournament.name}. Ya no tienes que jugar sus próximos partidos.`,
          "Los que hayas jugado siguen en tu historial.",
        ],
        facts: [
          ["Categoría", data.category],
          ["Referencia", data.reference],
        ],
        action: { label: "Ver el torneo", path: `/torneos/${data.tournament.slug}` },
        notes: ["Si no lo esperabas, consulta con la organización e indica la referencia."],
      };
    }
    case "partner_changed": {
      const data = registrationSchema.extend({ previous_partner: z.string() }).parse(payload);
      return {
        subject: `Cambio de pareja: ${data.tournament.name}`,
        title: "Cambia tu pareja",
        paragraphs: [
          `La organización ha hecho una sustitución: en ${data.tournament.name} juegas ahora con ${cleanName(data.partner)} en lugar de ${cleanName(data.previous_partner)}.`,
          "Conserváis la plaza y, si ya hay cuadro, vuestro sitio en él.",
        ],
        facts: [
          ["Categoría", data.category],
          ["Referencia", data.reference],
        ],
        action: MY_AREA,
        notes: ["Si no lo esperabas, consulta con la organización e indica la referencia."],
      };
    }
    case "draw_published": {
      const data = drawSchema.parse(payload);
      return {
        subject: `${data.replaces ? "Nuevo cuadro" : "Cuadro publicado"}: ${data.category}, ${data.tournament.name}`,
        title: data.replaces ? "Hay un cuadro nuevo" : "Ya está el cuadro",
        paragraphs: [
          data.replaces
            ? `El cuadro de ${data.category} ha cambiado y sustituye al anterior. No tengas en cuenta los partidos que te comunicamos antes.`
            : `Ya puedes ver el cuadro de ${data.category} en ${data.tournament.name}.`,
          ...(data.match ? [`Este es el primer partido que jugáis ${cleanName(data.partner)} y tú:`] : []),
        ],
        facts: data.match ? matchFacts(data.match) : [],
        action: {
          label: "Ver el cuadro",
          path: `/torneos/${data.tournament.slug}/cuadros?categoria=${data.category_slug}`,
        },
        notes: ["Si cambia la hora o la pista, te avisaremos con otro correo."],
      };
    }
    case "match_scheduled":
    case "match_changed":
    case "match_unscheduled":
    case "match_removed": {
      const data = matchChangeSchema.parse(payload);
      const { match, previous } = data;
      const base = { action: MY_AREA, notes: [`${data.tournament.name}, ${data.category}. ${SIGN_IN}`] };
      const before = previous ? whenAndWhere(previous) : "";
      if (match.at && kind === "match_scheduled") {
        return {
          ...base,
          subject: `Tu próximo partido: ${whenAndWhere({ ...match, at: match.at })}`,
          title: "Tu próximo partido",
          paragraphs: [`${cleanName(data.partner)} y tú ya tenéis hora para el próximo partido.`],
          facts: matchFacts(match),
        };
      }
      if (match.at && kind === "match_changed") {
        const sameTime = previous !== null && Date.parse(previous.at) === Date.parse(match.at);
        return {
          ...base,
          subject: `${sameTime ? "Cambio de pista" : "Cambio de horario"}: ${whenAndWhere({ ...match, at: match.at })}`,
          title: sameTime ? "Cambia la pista" : "Cambia tu partido",
          paragraphs: [`Ha cambiado el partido que jugáis ${cleanName(data.partner)} y tú. Antes era: ${before}.`],
          facts: matchFacts(match),
        };
      }
      if (kind === "match_unscheduled") {
        return {
          ...base,
          subject: `Partido aplazado: ya no es el ${before}`,
          title: "Partido sin hora",
          paragraphs: [
            `${cleanName(data.partner)} y tú ya no jugáis el ${before}. Te avisaremos cuando el partido tenga una hora nueva.`,
          ],
          facts: matchFacts(match),
        };
      }
      return {
        ...base,
        subject: `Ya no juegas el ${before}`,
        title: "Ese partido ya no es tuyo",
        paragraphs: [
          `Ha cambiado el cuadro: ${cleanName(data.partner)} y tú ya no tenéis que jugar el ${before}.`,
          "Si te toca otro partido, te llegará en otro correo.",
        ],
        facts: [],
      };
    }
    case "tournament_changed": {
      const { tournament, previous } = tournamentChangeSchema.parse(payload);
      const newDates = previous.starts_on !== tournament.starts_on || previous.ends_on !== tournament.ends_on;
      const newVenue = previous.club !== tournament.club || previous.city !== tournament.city;
      const what = newDates && newVenue ? "fechas y de sede" : newDates ? "fechas" : "sede";
      const before = [
        ...(newDates ? [formatDateRange(previous.starts_on, previous.ends_on)] : []),
        ...(newVenue ? [venue(previous) ?? "sede por confirmar"] : []),
      ].join(", ");
      return {
        subject: `Cambio de ${what}: ${tournament.name}`,
        title: `Cambio de ${what}`,
        paragraphs: [
          `La organización ha hecho un cambio de ${what} en ${tournament.name}. Antes era: ${before}.`,
          "Tu inscripción sigue en pie. Si ya tenías un partido con hora, te avisaremos si cambia.",
        ],
        facts: [
          ["Fechas", formatDateRange(tournament.starts_on, tournament.ends_on)],
          ["Sede", venue(tournament) ?? "Por confirmar"],
        ],
        action: MY_AREA,
        notes: [SIGN_IN, "Si ya no puedes jugar, avisa a la organización."],
      };
    }
    case "tournament_cancelled": {
      const { tournament } = z.object({ tournament: tournamentSchema }).parse(payload);
      return {
        subject: `Torneo cancelado: ${tournament.name}`,
        title: "Torneo cancelado",
        paragraphs: [`La organización ha cancelado ${tournament.name}. No se jugará ningún partido.`],
        facts: tournamentFacts(tournament),
        action: { label: "Ver otros torneos", path: "/torneos" },
        notes: ["Si ya habías pagado, consulta la devolución con la organización."],
      };
    }
    case "tournament_reactivated": {
      const { tournament } = z.object({ tournament: tournamentSchema }).parse(payload);
      return {
        subject: `El torneo sigue adelante: ${tournament.name}`,
        title: "El torneo sigue adelante",
        paragraphs: [
          `Te dijimos que ${tournament.name} estaba cancelado, pero al final se juega. Tu inscripción sigue en pie.`,
        ],
        facts: tournamentFacts(tournament),
        action: MY_AREA,
        notes: [SIGN_IN],
      };
    }
  }
}

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

/** Redacta un correo. No envía nada ni consulta datos: todo viene en `payload`. */
export function renderEmail(
  { kind, payload, firstName }: { kind: EmailKind; payload: unknown; firstName: string },
  siteUrl: string,
  phones: ContactPhone[] = [],
) {
  const { subject, title, paragraphs, facts, action, notes } = compose(kind, payload);
  const absolute = (path: string) => new URL(path, siteUrl).toString();
  const url = absolute(action.path);
  const greeting = `Hola, ${cleanName(firstName)}:`;

  const contactLabel = "Contacto de la organización";
  const text = [
    title.toUpperCase(),
    greeting,
    ...paragraphs,
    ...(facts.length > 0 ? [facts.map(([label, value]) => `${label}: ${value}`).join("\n")] : []),
    `${action.label}: ${url}`,
    ...notes.map((note) => (typeof note === "string" ? note : `${note.text}: ${absolute(note.path)}`)),
    ...(phones.length > 0 ? [`${contactLabel}: ${phones.map(({ label }) => label).join(" / ")}`] : []),
    "Open Pádel Huelva",
  ].join("\n\n");

  const paragraph = (content: string) => `<p style="margin:0 0 16px">${escapeHtml(content)}</p>`;
  const noteHtml = (note: Content["notes"][number]) =>
    typeof note === "string"
      ? escapeHtml(note)
      : `<a href="${escapeHtml(absolute(note.path))}" style="color:#003D91">${escapeHtml(note.text)}</a>`;
  const contactHtml =
    phones.length > 0
      ? `<p style="margin:16px 0 0;font-size:14px">${contactLabel}: ${phones
          .map(({ label, href }) => `<a href="${escapeHtml(href)}" style="color:#003D91;white-space:nowrap">${escapeHtml(label)}</a>`)
          .join(" / ")}</p>`
      : "";
  const rows = facts
    .map(
      ([label, value]) =>
        `<tr><td style="padding:8px 16px 8px 0;border-top:1px solid #DCE3EC;color:#4A5B73;font-size:14px;vertical-align:top;white-space:nowrap">${escapeHtml(label)}</td><td style="padding:8px 0;border-top:1px solid #DCE3EC;font-weight:700">${escapeHtml(value)}</td></tr>`,
    )
    .join("");
  const html = `<!doctype html>
<html lang="es">
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(subject)}</title></head>
  <body style="margin:0;background:#F2F5F9;font-family:Inter,Arial,sans-serif;color:#06172E">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr>
        <td align="center" style="padding:32px 16px">
          <table role="presentation" width="100%" style="max-width:480px;background:#FFFFFF" cellpadding="0" cellspacing="0">
            <tr><td style="background:#003D91;border-bottom:4px solid #CCFF00;padding:24px;color:#FFFFFF;font-size:20px;font-weight:700">Open Pádel Huelva</td></tr>
            <tr>
              <td style="padding:24px;font-size:16px;line-height:1.5">
                <h1 style="margin:0 0 16px;font-size:26px;line-height:1.2">${escapeHtml(title)}</h1>
                ${[greeting, ...paragraphs].map(paragraph).join("\n                ")}
                ${rows && `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;border-bottom:1px solid #DCE3EC">${rows}</table>`}
                <p style="margin:0 0 24px"><a href="${escapeHtml(url)}" style="display:inline-block;background:#CCFF00;color:#06172E;padding:14px 24px;font-weight:700;text-decoration:none;border-radius:8px">${escapeHtml(action.label)}</a></p>
                ${notes.map((note) => `<p style="margin:0 0 8px;font-size:14px;color:#4A5B73">${noteHtml(note)}</p>`).join("\n                ")}
                ${contactHtml}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
  return { subject, text, html };
}
