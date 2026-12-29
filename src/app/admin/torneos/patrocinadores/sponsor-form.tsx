"use client";

import { useState } from "react";
import { ConfirmButton } from "@/components/form/confirm-button";
import { Field } from "@/components/form/field";
import { FormFooter } from "@/components/form/form-footer";
import { ImageField } from "@/components/form/image-field";
import { useFormAction } from "@/components/form/use-form-action";
import { SponsorLogo } from "@/components/sponsor-list";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { StoredImage } from "@/modules/images/limits";
import { deleteSponsor, saveSponsor } from "@/modules/tournaments/actions";

type Sponsor = {
  id: string;
  name: string;
  website_url: string | null;
  logo: StoredImage | null;
  tournamentCount: number;
};

export function SponsorForm({ sponsor }: { sponsor?: Sponsor }) {
  const { formProps, errors, message, pending, saved } = useFormAction(
    saveSponsor.bind(null, sponsor?.id ?? null),
  );
  const [busy, setBusy] = useState(false);
  // Hay varios formularios en la página: cada campo necesita un id propio.
  const id = (field: string) => `${sponsor?.id ?? "nuevo"}-${field}`;

  return (
    <div className="grid gap-5 p-5">
      <form {...formProps} className="grid gap-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field name={id("name")} label="Nombre" error={errors.name}>
            {(field) => (
              <Input {...field} name="name" defaultValue={sponsor?.name} maxLength={80} required />
            )}
          </Field>
          <Field
            name={id("websiteUrl")}
            label="Web (opcional)"
            hint="Se abre al pulsar su logotipo."
            error={errors.websiteUrl}
          >
            {(field) => (
              <Input
                {...field}
                name="websiteUrl"
                type="url"
                placeholder="www.ejemplo.es"
                defaultValue={sponsor?.website_url ?? ""}
                maxLength={300}
              />
            )}
          </Field>
        </div>
        <div key={sponsor?.logo?.id ?? "sin-logotipo"} className="grid gap-4">
          <ImageField
            id={id("logo")}
            name="logo"
            label="Logotipo (opcional)"
            hint="JPG, PNG o WebP. Se muestra sobre fondo blanco. Sin logotipo se ve el nombre."
            error={errors.logo}
            frameClassName="h-28 w-48 p-4"
            onBusy={setBusy}
          >
            {sponsor?.logo ? <SponsorLogo sponsor={sponsor} /> : null}
          </ImageField>
          {sponsor?.logo && (
            <Label className="flex min-h-11 items-center gap-3">
              <input type="checkbox" name="removeLogo" className="size-5 shrink-0 accent-blue" />
              Quitar el logotipo actual
            </Label>
          )}
        </div>
        <FormFooter
          label={sponsor ? "Guardar patrocinador" : "Crear patrocinador"}
          pending={pending || busy}
          saved={saved}
          message={message}
        />
      </form>
      {sponsor && (
        <ConfirmButton
          label="Eliminar patrocinador"
          question={
            sponsor.tournamentCount > 0
              ? `Dejará de verse en ${sponsor.tournamentCount === 1 ? "el torneo que lo muestra" : `los ${sponsor.tournamentCount} torneos que lo muestran`}. No se puede deshacer.`
              : "No se puede deshacer."
          }
          action={() => deleteSponsor(sponsor.id)}
        />
      )}
    </div>
  );
}
