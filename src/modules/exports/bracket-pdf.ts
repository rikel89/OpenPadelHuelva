import { readFile } from "node:fs/promises";
import { join } from "node:path";
import PDFDocument from "pdfkit";
import { ACCENT_PATH, ISOTYPE_PATH, WORDMARK_PATH } from "@/components/brand/logo-paths";
import { formatDate, formatDateTime, formatTime } from "@/lib/dates";
import type { MatchState, SlotState } from "@/modules/competition/bracket";
import { OUTCOME_LABEL } from "@/modules/competition/view";
import { BRACKET_LABEL } from "@/modules/labels";
import { layoutBracket } from "./bracket-layout";

export type BracketPage = {
  category: string;
  isDraft: boolean;
  states: MatchState[];
  schedule: Map<string, { at: string | null; court: string | null }>;
};

export type BracketPdfInput = {
  tournament: string;
  /** Fechas y sede. */
  subtitle: string;
  sponsors: string[];
  /** Dirección de los cuadros en la web, que siempre están al día. */
  url: string;
  pairs: Map<string, string>;
  pages: BracketPage[];
  generatedAt: Date;
};

const COLOR = {
  blue: "#003D91",
  navy: "#06172E",
  lime: "#CCFF00",
  white: "#FFFFFF",
  accent: "#E3ECF9",
  muted: "#4A5B73",
  border: "#7B8BA3",
};

const FONTS = {
  text: "Inter-Regular.ttf",
  bold: "Inter-SemiBold.ttf",
  title: "BarlowCondensed-Bold.ttf",
  headline: "BarlowCondensed-ExtraBoldItalic.ttf",
};

// A4 apaisado, en puntos.
const A4 = { width: 841.89, height: 595.28 };
const MARGIN = 24;
const HEADER = 58;
const TITLES = 38;
const FOOTER = 26;
const GAP = 5;
const LINE = 9;
const MIN_COLUMN = 86;
const MIN_ROW = 52;
// Con el día y la pista en líneas distintas, el partido es más alto.
const MIN_TALL_ROW = 66;
const DETAIL_LINE = 8;
/** Letra más pequeña con la que se lee bien un nombre. La hoja crece para no bajar de ella. */
const NAME_SIZE = 6.5;
// Un nombre larguísimo no encoge todo el cuadro: a partir de aquí se recorta.
const MAX_COLUMN = 140;

type Doc = InstanceType<typeof PDFDocument>;

const loadFonts = () =>
  Object.entries(FONTS).map(
    async ([name, file]) => [name, await readFile(join(process.cwd(), "assets/fonts", file))] as const,
  );

/** Cuadros en PDF, uno por página, con la disposición de los de la empresa. */
export async function renderBracketPdf(input: BracketPdfInput): Promise<Buffer> {
  const fonts = await Promise.all(loadFonts());
  const doc = new PDFDocument({
    autoFirstPage: false,
    margin: 0,
    // Sin esto, pdfkit busca en disco los datos de Helvetica.
    font: null as unknown as string,
    info: {
      Title: `Cuadros de ${input.tournament}`,
      Author: "Open Pádel Huelva",
      CreationDate: input.generatedAt,
    },
  });
  for (const [name, data] of fonts) doc.registerFont(name, data);

  const chunks: Buffer[] = [];
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  for (const page of input.pages) drawPage(doc, input, page);
  doc.end();
  return done;
}

function drawPage(doc: Doc, input: BracketPdfInput, page: BracketPage) {
  const layout = layoutBracket(page.states);
  const narrowest = Math.max(MIN_COLUMN, (A4.width - 2 * MARGIN) / layout.columns.length) - 2 * GAP;
  const longestName = widestPlayer(doc, page.states, input.pairs);
  // Con apellidos, el marcador no suele caber al lado de los nombres: entonces va debajo, en todo el cuadro.
  const scoreBelow = page.states.some(
    ({ result }) => result && result.sets.length > 0 && longestName > nameWidth(narrowest, result.sets.length),
  );
  const minColumn = Math.max(MIN_COLUMN, Math.min(MAX_COLUMN, longestName + CARD_PADDING + 1 + 2 * GAP));
  // Solo la primera ronda va tan junta que necesita más hoja: las demás tienen el doble de sitio o más.
  const isTall = page.states.some(
    (match) =>
      match.node.bracket === "main" &&
      match.node.round === 1 &&
      (scoreBelow || detailLines(doc, match, narrowest, false, page.schedule.get(match.node.id)).length > 1),
  );
  // Un cuadro que no cabe en un A4 usa una hoja mayor de la misma proporción: al imprimir se ajusta.
  const scale = Math.max(
    1,
    (layout.columns.length * minColumn) / (A4.width - 2 * MARGIN),
    (layout.rows * (isTall ? MIN_TALL_ROW : MIN_ROW)) / (A4.height - HEADER - TITLES - FOOTER - 12),
  );
  const width = A4.width * scale;
  const height = A4.height * scale;
  doc.addPage({ size: [width, height], margin: 0 });

  drawHeader(doc, input, page, width);

  const left = MARGIN;
  const top = HEADER + 6;
  const columnWidth = (width - 2 * MARGIN) / layout.columns.length;
  const bodyTop = top + TITLES;
  const rowHeight = (height - bodyTop - FOOTER) / layout.rows;
  const x = (column: number) => left + column * columnWidth;
  const y = (row: number) => bodyTop + row * rowHeight;

  layout.columns.forEach((column, index) => {
    // El nombre del cuadro ocupa todas sus columnas: se escribe una vez, sobre la primera.
    const isFirst = layout.columns.findIndex(({ bracket }) => bracket === column.bracket) === index;
    if (isFirst) {
      const span = layout.columns.filter(({ bracket }) => bracket === column.bracket).length;
      const isMain = column.bracket === "main";
      const fill = column.bracket === null ? COLOR.navy : isMain ? COLOR.lime : COLOR.blue;
      doc.rect(x(index), top, span * columnWidth, 19).fill(fill);
      if (column.bracket) {
        doc.font("headline").fontSize(14).fillColor(isMain ? COLOR.navy : COLOR.white);
        centered(doc, BRACKET_LABEL[column.bracket], x(index), top + 1.5, span * columnWidth);
      }
    }
    const isDark = column.isChampion || column.bracket === null;
    doc.rect(x(index), top + 19, columnWidth, 15).fill(isDark ? COLOR.navy : COLOR.accent);
    doc.font("title").fontSize(11).fillColor(isDark ? COLOR.white : COLOR.blue);
    centered(doc, column.title, x(index), top + 20, columnWidth);
  });

  doc.lineWidth(0.8).strokeColor(COLOR.border);
  for (const { from, to } of layout.lines) {
    const direction = to.column > from.column ? 1 : -1;
    const start = x(from.column) + (direction === 1 ? columnWidth - GAP : GAP);
    const middle = x(from.column) + (direction === 1 ? columnWidth : 0);
    doc
      .moveTo(start, y(from.y))
      .lineTo(middle, y(from.y))
      .lineTo(middle, y(to.y))
      .lineTo(middle + direction * GAP, y(to.y))
      .stroke();
  }

  const cardWidth = columnWidth - 2 * GAP;
  for (const { match, column, y: row } of layout.matches) {
    drawMatch(doc, match, x(column) + GAP, y(row), cardWidth, input.pairs, scoreBelow, page.schedule.get(match.node.id));
  }
  for (const { column, y: row, winnerId } of layout.champions) {
    const boxHeight = 30;
    const box = [x(column) + GAP, y(row) - boxHeight / 2, cardWidth, boxHeight, 4] as const;
    if (winnerId) {
      doc.roundedRect(...box).fill(COLOR.lime);
      doc.fillColor(COLOR.navy);
      writeName(doc, nameLines(doc, input.pairs.get(winnerId) ?? "Pareja", "bold", cardWidth - 10), box[0] + 5, y(row));
    } else {
      doc.lineWidth(0.8).dash(3, { space: 2 }).roundedRect(...box).fillAndStroke(COLOR.white, COLOR.border).undash();
    }
  }

  doc.font("text").fontSize(7).fillColor(COLOR.muted);
  const footer = height - 16;
  const stamp = `Datos del ${formatDateTime(input.generatedAt)}. Al día en ${input.url.replace(/^https?:\/\//, "")}`;
  doc.text(stamp, MARGIN, footer, { lineBreak: false });
  if (input.sponsors.length > 0) {
    const text = fit(doc, `Patrocinan: ${input.sponsors.join(", ")}`, width - 3 * MARGIN - doc.widthOfString(stamp));
    doc.text(text, width - MARGIN - doc.widthOfString(text), footer, { lineBreak: false });
  }
}

function drawHeader(doc: Doc, input: BracketPdfInput, page: BracketPage, width: number) {
  doc.rect(0, 0, width, HEADER).fill(COLOR.navy);
  doc.rect(0, HEADER - 3, width, 3).fill(COLOR.lime);

  doc.save().translate(MARGIN, 11).scale(0.42).path(ISOTYPE_PATH).fill(COLOR.white, "even-odd").restore();
  doc.save().translate(MARGIN + 44, 16).scale(0.36);
  doc.path(WORDMARK_PATH).fill(COLOR.white, "even-odd");
  doc.path(ACCENT_PATH).fill(COLOR.lime).restore();

  const right = width - MARGIN;
  doc.font("headline").fontSize(22);
  const category = page.category;
  const categoryWidth = doc.widthOfString(category);
  doc.fillColor(COLOR.lime).text(category, right - categoryWidth, page.isDraft ? 8 : 15, { lineBreak: false });
  if (page.isDraft) {
    doc.font("bold").fontSize(9);
    const draft = "Borrador sin publicar";
    doc.fillColor(COLOR.white).text(draft, right - doc.widthOfString(draft), 35, { lineBreak: false });
  }

  const start = MARGIN + 176;
  const available = right - Math.max(categoryWidth, 100) - 16 - start;
  doc.font("headline").fontSize(22).fillColor(COLOR.white);
  doc.text(fit(doc, input.tournament, available), start, 8, { lineBreak: false });
  doc.font("text").fontSize(9);
  doc.text(fit(doc, input.subtitle, available), start, 35, { lineBreak: false });
}

function drawMatch(
  doc: Doc,
  match: MatchState,
  x: number,
  middle: number,
  width: number,
  pairs: Map<string, string>,
  scoreBelow: boolean,
  time?: { at: string | null; court: string | null },
) {
  const { result, status, winnerId } = match;
  const name = (id: string) => pairs.get(id) ?? "Pareja";
  if (status === "bye") {
    const text = nameLines(doc, name(winnerId!), "bold", width - 10);
    const height = text.lines.length * LINE + 17;
    doc.lineWidth(0.6).dash(2, { space: 2 });
    doc.roundedRect(x, middle - height / 2, width, height, 3).fillAndStroke(COLOR.white, COLOR.border).undash();
    doc.fillColor(COLOR.navy);
    writeName(doc, text, x + 5, middle - 5);
    doc.font("text").fontSize(6.5).fillColor(COLOR.muted);
    doc.text("Pasa sin jugar", x + 5, middle + height / 2 - 11, { lineBreak: false });
    return;
  }

  const sets = scoreBelow ? [] : (result?.sets ?? []);
  const setWidth = setWidthFor(width);
  const textWidth = nameWidth(width, sets.length);
  const rows = ([match.a, match.b] as const).map((slot: SlotState) => {
    const won = slot.kind === "pair" && slot.id === winnerId;
    // Los sitios por decidir quedan en blanco: se pueden escribir a mano en el cuadro impreso.
    const label = slot.kind === "pair" ? name(slot.id) : slot.kind === "empty" ? "Sin rival" : "";
    const text = nameLines(doc, label, won ? "bold" : "text", textWidth);
    return { won, text, isPair: slot.kind === "pair", height: text.lines.length * LINE + 4 };
  });
  const details = detailLines(doc, match, width, scoreBelow, time);
  const detailsHeight = details.length > 0 ? details.length * DETAIL_LINE + 3 : 0;
  const height = rows[0].height + rows[1].height + detailsHeight;
  const top = middle - height / 2;

  doc.save().roundedRect(x, top, width, height, 3).clip();
  doc.rect(x, top, width, height).fill(COLOR.white);
  let y = top;
  rows.forEach(({ won, text, isPair, height: rowHeight }, index) => {
    if (won) doc.rect(x, y, 3, rowHeight).fill(COLOR.lime);
    doc.fillColor(isPair ? COLOR.navy : COLOR.muted);
    writeName(doc, text, x + 7, y + rowHeight / 2);
    const side = index === 0 ? "a" : "b";
    sets.forEach((set, number) => {
      const wonSet = set[side] > set[side === "a" ? "b" : "a"];
      doc.font(wonSet ? "bold" : "text").fontSize(8).fillColor(wonSet ? COLOR.navy : COLOR.muted);
      centered(doc, String(set[side]), x + width - 3 - (sets.length - number) * setWidth, y + rowHeight / 2 - 5, setWidth);
    });
    y += rowHeight;
  });
  if (details.length > 0) {
    doc.rect(x, y, width, detailsHeight).fill(COLOR.accent);
    doc.font("bold").fontSize(6.5).fillColor(COLOR.blue);
    if (details.some((line) => doc.widthOfString(line) > width - 10)) doc.fontSize(5.8);
    details.forEach((line, index) => {
      doc.text(fit(doc, line, width - 10), x + 7, y + 1.5 + index * DETAIL_LINE, { lineBreak: false });
    });
  }
  doc.restore();
  doc.lineWidth(0.6).strokeColor(COLOR.border);
  doc.moveTo(x, top + rows[0].height).lineTo(x + width, top + rows[0].height).stroke();
  doc.roundedRect(x, top, width, height, 3).stroke();
}

const CARD_PADDING = 11;
const setWidthFor = (width: number) => (width < 100 ? 8.5 : 11);
/** Sitio para los nombres en un partido con esos sets al lado. */
const nameWidth = (width: number, sets: number) => width - CARD_PADDING - sets * setWidthFor(width);

/** Lo que ocupa el jugador con el nombre más largo del cuadro, si gana y va en negrita. */
function widestPlayer(doc: Doc, states: readonly MatchState[], pairs: Map<string, string>): number {
  const ids = states.flatMap(({ a, b }) => [a, b].flatMap((slot) => (slot.kind === "pair" ? [slot.id] : [])));
  doc.font("bold").fontSize(NAME_SIZE);
  const widths = [...new Set(ids)].flatMap((id) => playersOf(pairs.get(id) ?? "Pareja").map((name) => doc.widthOfString(name)));
  return Math.max(0, ...widths);
}

const playersOf = (pair: string) =>
  pair.split(" / ").map((player, index, all) => (index < all.length - 1 ? `${player} /` : player));

/** Pie del partido: el marcador si va debajo, o día, hora y pista en una línea si caben; si no, la pista debajo. */
function detailLines(
  doc: Doc,
  { result, status }: MatchState,
  width: number,
  scoreBelow: boolean,
  time?: { at: string | null; court: string | null },
): string[] {
  if (status === "finished") {
    const score = scoreBelow && result?.sets.map(({ a, b }) => `${a}-${b}`).join("  ");
    const outcome = result && result.outcome !== "played" && OUTCOME_LABEL[result.outcome];
    const line = [score, outcome].filter(Boolean).join(" · ");
    return line ? [line] : [];
  }
  const parts = [time?.at ? `${formatDate(time.at).slice(0, 5)}, ${formatTime(time.at)}` : null, time?.court ?? null];
  const details = parts.filter((part): part is string => Boolean(part));
  if (details.length < 2) return details;
  const line = details.join(" · ");
  doc.font("bold").fontSize(5.8);
  return doc.widthOfString(line) <= width - 10 ? [line] : details;
}

type Name = { lines: string[]; size: number; font: "text" | "bold" };

/** Una línea si cabe; si no, una por jugador, con la letra algo menor si hace falta. */
function nameLines(doc: Doc, pair: string, font: Name["font"], width: number): Name {
  doc.font(font).fontSize(7.5);
  if (doc.widthOfString(pair) <= width) return { lines: [pair], size: 7.5, font };
  const players = playersOf(pair);
  const size = [7.5, 7, 6.5, 6].find((candidate) => {
    doc.fontSize(candidate);
    return players.every((player) => doc.widthOfString(player) <= width);
  });
  return { lines: players.map((player) => fit(doc, player, width)), size: size ?? 6, font };
}

function writeName(doc: Doc, { lines, size, font }: Name, x: number, middle: number) {
  doc.font(font).fontSize(size);
  lines.forEach((line, index) => {
    doc.text(line, x, middle - (lines.length * LINE) / 2 + index * LINE, { lineBreak: false });
  });
}

function centered(doc: Doc, text: string, x: number, y: number, width: number) {
  doc.text(text, x + (width - doc.widthOfString(text)) / 2, y, { lineBreak: false });
}

/** Recorta con puntos suspensivos lo que no cabe, con la letra que esté puesta. */
function fit(doc: Doc, text: string, width: number): string {
  if (doc.widthOfString(text) <= width) return text;
  let end = text.length;
  while (end > 1 && doc.widthOfString(`${text.slice(0, end).trimEnd()}…`) > width) end--;
  return `${text.slice(0, end).trimEnd()}…`;
}
