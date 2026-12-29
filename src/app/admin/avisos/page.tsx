import type { Metadata } from "next";
import { EmptyState } from "@/components/states";
import { TournamentPicker } from "@/components/tournament-picker";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader } from "@/components/ui/table";
import { formatDateTime, today } from "@/lib/dates";
import { selectTournament } from "@/modules/admin/select-tournament";
import { requireAdmin } from "@/modules/auth/session";
import { contactPhones } from "@/modules/notifications/contact";
import type { EmailKind } from "@/modules/notifications/message";
import { listEmails } from "@/modules/notifications/queries";
import { getTransport } from "@/modules/notifications/transport";
import { listTournaments } from "@/modules/tournaments/queries";
import { RetryButton } from "./retry-button";

export const metadata: Metadata = { title: "Avisos" };

const KIND: Record<EmailKind, string> = {
  registration_confirmed: "Inscripción confirmada",
  registration_cancelled: "Inscripción cancelada",
  player_added: "Entra en una pareja",
  player_removed: "Sale de una pareja",
  partner_changed: "Cambio de pareja",
  draw_published: "Cuadro publicado",
  match_scheduled: "Próximo partido",
  match_changed: "Cambio de hora o pista",
  match_unscheduled: "Partido sin hora",
  match_removed: "Ya no juega ese partido",
  tournament_changed: "Cambio de fechas o sede",
  tournament_cancelled: "Torneo cancelado",
  tournament_reactivated: "El torneo sigue adelante",
};

type Status = Awaited<ReturnType<typeof listEmails>>["messages"][number]["status"];
const STATUS: Record<Status, { text: string; variant: BadgeVariant }> = {
  pending: { text: "En espera", variant: "warning" },
  sending: { text: "Enviando", variant: "info" },
  sent: { text: "Enviado", variant: "default" },
  failed: { text: "No enviado", variant: "danger" },
  // Sustituido por un aviso posterior o caducado antes de poder salir.
  skipped: { text: "Descartado", variant: "neutral" },
};

export default async function AdminEmailsPage({ searchParams }: PageProps<"/admin/avisos">) {
  await requireAdmin("/admin/avisos");
  const { torneo } = await searchParams;
  const tournaments = await listTournaments();
  const selected = selectTournament(tournaments, typeof torneo === "string" ? torneo : undefined, today());
  const emails = selected ? await listEmails(selected.id) : null;
  const transport = getTransport();
  const unsent = emails ? emails.waiting + emails.failed : 0;

  return (
    <>
      <h1 className="headline text-5xl md:text-6xl">Avisos</h1>
      <p className="mt-4 max-w-prose text-muted-foreground">
        Correos que reciben los jugadores cuando se confirma o cancela su inscripción, se publica su cuadro o
        cambia un partido.
      </p>
      {selected && (
        <TournamentPicker tournaments={tournaments} current={selected.slug} basePath="/admin/avisos" />
      )}
      {transport?.name === "local" && (
        <p className="mt-6 max-w-4xl rounded-lg border-l-4 border-blue bg-accent p-4">
          Estás en modo de pruebas: los correos no salen a nadie, llegan a tu{" "}
          <a href="http://127.0.0.1:54324" target="_blank" className="text-blue underline underline-offset-4">
            buzón local
          </a>
          .
        </p>
      )}
      {!transport && (
        <p className="mt-6 max-w-4xl rounded-lg border-l-4 border-destructive bg-card p-4">
          El envío de correos no está configurado. Los avisos esperan en la cola hasta que caducan.
        </p>
      )}
      {contactPhones().length === 0 && (
        <p className="mt-6 max-w-4xl rounded-lg border-l-4 border-destructive bg-card p-4">
          Los correos salen sin teléfono de contacto. Indícalo en la variable <code>CONTACT_PHONES</code>.
        </p>
      )}
      {selected && unsent > 0 && (
        <section className="mt-6 flex max-w-4xl flex-wrap items-center justify-between gap-4 rounded-lg border bg-card p-5">
          <p>
            <strong>{unsent === 1 ? "1 aviso no ha salido." : `${unsent} avisos no han salido.`}</strong>{" "}
            {emails!.failed > 0
              ? "Algún envío ha fallado."
              : "Se reintentan solos con el siguiente cambio que hagas."}
          </p>
          {transport && <RetryButton tournamentId={selected.id} />}
        </section>
      )}
      <div className="mt-6">
        {emails && emails.messages.length > 0 ? (
          <>
            <Table>
              <TableHeader>
                <tr>
                  <TableHead>Jugador</TableHead>
                  <TableHead>Aviso</TableHead>
                  <TableHead className="hidden md:table-cell">Fecha</TableHead>
                  <TableHead>Estado</TableHead>
                </tr>
              </TableHeader>
              <TableBody>
                {emails.messages.map((message) => {
                  const status = STATUS[message.status];
                  const at = formatDateTime(message.sent_at ?? message.created_at);
                  return (
                    <tr key={message.id}>
                      <TableCell className="font-semibold">{message.players.display_name}</TableCell>
                      <TableCell>
                        {KIND[message.kind]}
                        <span className="mt-1 block text-xs tabular-nums text-muted-foreground md:hidden">{at}</span>
                      </TableCell>
                      <TableCell className="hidden tabular-nums md:table-cell">{at}</TableCell>
                      <TableCell>
                        <Badge variant={status.variant}>{status.text}</Badge>
                        {message.last_error && message.status !== "sent" && (
                          <span className="mt-1 block text-xs text-muted-foreground">{message.last_error}</span>
                        )}
                      </TableCell>
                    </tr>
                  );
                })}
              </TableBody>
            </Table>
            {emails.isCut && <p className="mt-3 text-sm text-muted-foreground">Solo se muestran los últimos 200.</p>}
          </>
        ) : (
          <EmptyState
            title="Sin avisos"
            description="Aquí verás cada correo que se envíe a los jugadores de este torneo y si ha llegado a salir."
          />
        )}
      </div>
    </>
  );
}
