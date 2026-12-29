"use client";

import { useState } from "react";
import { ConfirmButton } from "@/components/form/confirm-button";
import { FormFooter } from "@/components/form/form-footer";
import { ImageField } from "@/components/form/image-field";
import { useFormAction } from "@/components/form/use-form-action";
import { TournamentPoster } from "@/components/tournament-poster";
import type { StoredImage } from "@/modules/images/limits";
import { removeTournamentPoster, saveTournamentPoster } from "@/modules/tournaments/actions";

export function PosterForm({
  tournamentId,
  name,
  poster,
}: {
  tournamentId: string;
  name: string;
  poster: StoredImage | null;
}) {
  const { formProps, errors, message, pending, saved } = useFormAction(
    saveTournamentPoster.bind(null, tournamentId),
  );
  const [busy, setBusy] = useState(false);

  return (
    <div className="grid gap-5 rounded-lg border bg-card p-5">
      <form {...formProps} className="grid gap-5">
        <ImageField
          // Al guardar otro cartel, el campo vuelve a empezar y muestra el guardado.
          key={poster?.id ?? "sin-cartel"}
          id="poster"
          name="poster"
          label="Imagen del cartel"
          hint="JPG, PNG o WebP. Se ve entero, sin recortar, en la página del torneo y en el área del jugador."
          error={errors.poster}
          frameClassName="h-64 w-48"
          onBusy={setBusy}
        >
          {poster ? (
            <TournamentPoster poster={poster} name={name} sizes="200px" className="size-full object-contain" />
          ) : null}
        </ImageField>
        <FormFooter label="Guardar cartel" pending={pending || busy} saved={saved} message={message} />
      </form>
      {poster && (
        <ConfirmButton
          label="Quitar cartel"
          question="El cartel dejará de verse y tendrás que volver a subirlo si lo quieres."
          action={() => removeTournamentPoster(tournamentId)}
        />
      )}
    </div>
  );
}
