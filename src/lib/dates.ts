export const TIME_ZONE = "Europe/Madrid";

type DateInput = string | Date;

function parts(value: DateInput, options: Intl.DateTimeFormatOptions, timeZone: string) {
  const formatted = new Intl.DateTimeFormat("es-ES", { ...options, timeZone }).formatToParts(
    new Date(value),
  );
  return Object.fromEntries(formatted.map((part) => [part.type, part.value]));
}

const isPlainDate = (value: DateInput) =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);

/** DD/MM/YYYY. Las fechas sin hora no se desplazan; los instantes se leen en hora de Madrid. */
export function formatDate(value: DateInput): string {
  const p = parts(
    value,
    { day: "2-digit", month: "2-digit", year: "numeric" },
    isPlainDate(value) ? "UTC" : TIME_ZONE,
  );
  return `${p.day}/${p.month}/${p.year}`;
}

export function formatTime(value: DateInput): string {
  const p = parts(value, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }, TIME_ZONE);
  return `${p.hour}:${p.minute}`;
}

export function formatDateTime(value: DateInput): string {
  return `${formatDate(value)}, ${formatTime(value)}`;
}

export function formatDateRange(start: string, end: string): string {
  return start === end ? formatDate(start) : `${formatDate(start)} a ${formatDate(end)}`;
}

/** Instante en el formato de un campo `datetime-local`, en hora de Madrid. */
export function toLocalInput(value: string | null): string {
  if (!value) return "";
  const [day, month, year] = formatDate(value).split("/");
  return `${year}-${month}-${day}T${formatTime(value)}`;
}

/** Inverso de `toLocalInput`: PostgreSQL entiende la zona y resuelve el cambio de hora. */
export function fromLocalInput(value: string): string {
  return `${value.replace("T", " ")} ${TIME_ZONE}`;
}

/** Día de hoy en Madrid, como YYYY-MM-DD. */
export function today(now: Date = new Date()): string {
  return formatDate(now).split("/").reverse().join("-");
}

/** Edad cumplida en una fecha de referencia. Ambas en formato YYYY-MM-DD. */
export function ageOn(birthDate: string, reference: string): number {
  const [by, bm, bd] = birthDate.split("-").map(Number);
  const [ry, rm, rd] = reference.split("-").map(Number);
  const hadBirthday = rm > bm || (rm === bm && rd >= bd);
  return ry - by - (hadBirthday ? 0 : 1);
}
