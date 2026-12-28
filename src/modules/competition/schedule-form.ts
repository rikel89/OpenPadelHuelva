import { z } from "zod";
import { localToInstant } from "@/lib/dates";
import type { ScheduleChange } from "./schedule";

const minutes = (min: number, max: number) => {
  const message = `Escribe los minutos, entre ${min} y ${max}.`;
  return z
    .string()
    .trim()
    .regex(/^\d{1,3}$/, message)
    .transform(Number)
    .refine((value) => value >= min && value <= max, message);
};

export const scheduleRulesSchema = z.object({
  matchMinutes: minutes(15, 300),
  /** Vacío: sin decidir. */
  restMinutes: z.union([z.literal("").transform(() => undefined), minutes(0, 600)], {
    error: "Escribe los minutos, entre 0 y 600, o déjalo vacío.",
  }),
});

/** Horas y pistas del formulario, con el error de cada campo. Sin hora, el partido queda sin programar. */
export function readScheduleForm(formData: FormData, days: readonly string[]) {
  const errors: Record<string, string> = {};
  const rows: ScheduleChange[] = [];
  for (const matchId of new Set(formData.getAll("matchId").map(String))) {
    const [day, time, court] = ["day", "time", "court"].map((name) =>
      String(formData.get(`${name}.${matchId}`) ?? ""),
    );
    if (!z.uuid().safeParse(matchId).success) continue;
    if (!time) {
      if (court) errors[`time.${matchId}`] = "Indica también la hora.";
      else rows.push({ matchId, start: null, courtId: null });
    } else if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
      errors[`time.${matchId}`] = "Escribe la hora completa.";
    } else if (!days.includes(day)) {
      errors[`day.${matchId}`] = "Elige un día del torneo.";
    } else if (court && !z.uuid().safeParse(court).success) {
      errors[`court.${matchId}`] = "Elige una pista de la lista.";
    } else {
      rows.push({ matchId, start: localToInstant(`${day}T${time}`), courtId: court || null });
    }
  }
  return { rows, errors };
}

export const MAX_COURTS = 40;

export const courtsSchema = z
  .array(
    z.object({
      id: z.uuid().nullable(),
      name: z.string().trim().min(1, "Escribe el nombre de la pista.").max(40, "Usa como máximo 40 caracteres."),
      isActive: z.boolean(),
    }),
  )
  .max(MAX_COURTS)
  .check(({ value, issues }) => {
    const seen = new Set<string>();
    value.forEach(({ name }, index) => {
      const key = name.toLocaleLowerCase("es");
      if (name && seen.has(key)) {
        issues.push({ code: "custom", input: name, path: [index, "name"], message: "Ya hay otra pista con ese nombre." });
      }
      seen.add(key);
    });
  });

export function readCourtRows(formData: FormData) {
  const keys = formData.getAll("courtKey").map(String);
  const rows = keys.map((key) => ({
    id: z.uuid().safeParse(key).success ? key : null,
    name: String(formData.get(`name.${key}`) ?? ""),
    isActive: formData.get(`isActive.${key}`) === "on",
  }));
  return { keys, rows };
}
