import { createHash } from "node:crypto";

/** Cambia cuando se publique el texto legal definitivo (ver PENDING_DECISIONS.md). */
export const PRIVACY_VERSION = "provisional-2026-12-28-2";

/**
 * Textos que se aceptan al inscribirse. La normativa se identifica por su contenido: el registro
 * de cambios del torneo conserva cada versión. Si no hay normativa publicada, no se acepta ninguna.
 */
export function consentDocuments(regulations: string | null) {
  const documents = [{ kind: "privacy", document_version: PRIVACY_VERSION }];
  if (regulations) {
    const hash = createHash("sha256").update(regulations).digest("hex");
    documents.push({ kind: "regulations", document_version: `sha256:${hash}` });
  }
  return documents;
}
