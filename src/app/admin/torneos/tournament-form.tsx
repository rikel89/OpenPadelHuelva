"use client";

import { useState } from "react";
import { Field } from "@/components/form/field";
import { FormFooter } from "@/components/form/form-footer";
import { useFormAction } from "@/components/form/use-form-action";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toLocalInput } from "@/lib/dates";
import { saveTournament } from "@/modules/tournaments/actions";
import { NEW_CLUB } from "@/modules/tournaments/schema";
import type { TournamentStatus } from "@/modules/tournaments/status";

type Values = {
  id: string;
  name: string;
  status: TournamentStatus;
  description: string | null;
  regulations: string | null;
  club_id: string | null;
  starts_on: string;
  ends_on: string;
  registration_opens_at: string | null;
  registration_closes_at: string | null;
};

export function TournamentForm({
  tournament,
  clubs,
}: {
  tournament?: Values;
  clubs: { id: string; name: string; city: string }[];
}) {
  const { formProps, errors, message, pending, saved } = useFormAction(
    saveTournament.bind(null, tournament?.id ?? null),
  );
  const [clubId, setClubId] = useState(tournament?.club_id ?? "");
  const [startsOn, setStartsOn] = useState(tournament?.starts_on ?? "");
  const [endsOn, setEndsOn] = useState(tournament?.ends_on ?? "");
  // Al guardar un club nuevo, la lista vuelve con él y el desplegable debe quedarse en ese club.
  const [savedClub, setSavedClub] = useState(tournament?.club_id);
  if (savedClub !== tournament?.club_id) {
    setSavedClub(tournament?.club_id);
    setClubId(tournament?.club_id ?? "");
  }

  const isAnnounced = tournament?.status === "published" || tournament?.status === "in_progress";
  const willNotify =
    isAnnounced &&
    (startsOn !== tournament.starts_on || endsOn !== tournament.ends_on || clubId !== (tournament.club_id ?? ""));

  return (
    <form {...formProps} className="grid gap-6 rounded-lg border bg-card p-5 md:p-6">
      <Field name="name" label="Nombre" error={errors.name}>
        {(field) => <Input {...field} defaultValue={tournament?.name} maxLength={120} required />}
      </Field>

      <div className="grid gap-6 sm:grid-cols-2">
        <Field name="startsOn" label="Primer día" error={errors.startsOn}>
          {(field) => (
            <Input
              {...field}
              type="date"
              required
              value={startsOn}
              onChange={(event) => {
                setStartsOn(event.target.value);
                if (!endsOn) setEndsOn(event.target.value);
              }}
            />
          )}
        </Field>
        <Field name="endsOn" label="Último día" error={errors.endsOn}>
          {(field) => (
            <Input
              {...field}
              type="date"
              required
              value={endsOn}
              onChange={(event) => setEndsOn(event.target.value)}
            />
          )}
        </Field>
      </div>

      <Field name="clubId" label="Sede" error={errors.clubId}>
        {(field) => (
          <Select {...field} value={clubId} onChange={(event) => setClubId(event.target.value)}>
            <option value="">Por confirmar</option>
            {clubs.map((club) => (
              <option key={club.id} value={club.id}>
                {club.name}, {club.city}
              </option>
            ))}
            <option value={NEW_CLUB}>Añadir una sede nueva…</option>
          </Select>
        )}
      </Field>
      {clubId === NEW_CLUB && (
        <div className="grid gap-6 rounded-lg bg-mist p-4 sm:grid-cols-2">
          <Field name="clubName" label="Nombre de la sede" error={errors.clubName}>
            {(field) => <Input {...field} maxLength={120} required />}
          </Field>
          <Field name="clubCity" label="Localidad" error={errors.clubCity}>
            {(field) => <Input {...field} maxLength={80} required />}
          </Field>
          <Field
            name="clubAddress"
            label="Dirección (opcional)"
            error={errors.clubAddress}
            className="sm:col-span-2"
          >
            {(field) => <Input {...field} maxLength={200} />}
          </Field>
        </div>
      )}

      <p role="status" className="rounded-lg border-l-4 border-blue bg-accent p-4 text-sm empty:hidden">
        {willNotify &&
          "Al guardar, los jugadores inscritos recibirán un correo con el cambio de fechas o de sede. Las horas y pistas ya asignadas no se mueven: revísalas en Horarios."}
      </p>

      <div className="grid gap-6 sm:grid-cols-2">
        <Field
          name="opensAt"
          label="Apertura de inscripciones"
          hint="Hora de Huelva. Puedes dejarlo vacío por ahora."
          error={errors.opensAt}
        >
          {(field) => (
            <Input
              {...field}
              type="datetime-local"
              defaultValue={toLocalInput(tournament?.registration_opens_at ?? null)}
            />
          )}
        </Field>
        <Field
          name="closesAt"
          label="Cierre de inscripciones"
          hint="Para cerrar antes de lo previsto, adelanta esta fecha."
          error={errors.closesAt}
        >
          {(field) => (
            <Input
              {...field}
              type="datetime-local"
              defaultValue={toLocalInput(tournament?.registration_closes_at ?? null)}
            />
          )}
        </Field>
      </div>

      <Field name="description" label="Presentación (opcional)" error={errors.description}>
        {(field) => (
          <Textarea {...field} defaultValue={tournament?.description ?? ""} maxLength={2000} />
        )}
      </Field>
      <Field name="regulations" label="Normativa (opcional)" error={errors.regulations}>
        {(field) => (
          <Textarea
            {...field}
            className="min-h-40"
            defaultValue={tournament?.regulations ?? ""}
            maxLength={20000}
          />
        )}
      </Field>

      <FormFooter
        label={tournament ? "Guardar datos" : "Crear borrador"}
        pending={pending}
        saved={saved}
        message={message}
      />
    </form>
  );
}
