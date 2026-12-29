import "server-only";
import { createClient } from "@/lib/supabase/server";

const LIMIT = 200;
const UNSENT = ["pending", "sending", "failed"] as const;

/** Últimos avisos de un torneo y cuántos quedan por salir o han fallado. Solo administración. */
export async function listEmails(tournamentId: string) {
  const supabase = await createClient();
  const [messages, waiting, failed] = await Promise.all([
    supabase
      .from("email_messages")
      .select("id, kind, status, last_error, created_at, sent_at, players (display_name)")
      .eq("tournament_id", tournamentId)
      .order("seq", { ascending: false })
      .limit(LIMIT),
    countEmails(tournamentId, ["pending", "sending"]),
    countEmails(tournamentId, ["failed"]),
  ]);
  if (messages.error) throw new Error("No se han podido cargar los avisos", { cause: messages.error });
  return { messages: messages.data, waiting, failed, isCut: messages.data.length === LIMIT };
}

/** Avisos del torneo que no han llegado a salir. */
export async function countEmails(
  tournamentId: string,
  statuses: readonly (typeof UNSENT)[number][] = UNSENT,
): Promise<number> {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("email_messages")
    .select("id", { count: "exact", head: true })
    .eq("tournament_id", tournamentId)
    .in("status", statuses);
  if (error) throw new Error("No se han podido contar los avisos", { cause: error });
  return count ?? 0;
}
