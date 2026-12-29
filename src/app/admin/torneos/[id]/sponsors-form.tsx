"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import { FormFooter } from "@/components/form/form-footer";
import { useFormAction } from "@/components/form/use-form-action";
import { SponsorLogo } from "@/components/sponsor-list";
import { Button } from "@/components/ui/button";
import type { StoredImage } from "@/modules/images/limits";
import { saveTournamentSponsors } from "@/modules/tournaments/actions";

type Sponsor = { id: string; name: string; logo: StoredImage | null };

export function SponsorsForm({
  tournamentId,
  sponsors,
  selectedIds,
}: {
  tournamentId: string;
  sponsors: Sponsor[];
  selectedIds: string[];
}) {
  const { formProps, markEdited, message, pending, saved } = useFormAction(
    saveTournamentSponsors.bind(null, tournamentId),
  );
  const [ids, setIds] = useState(selectedIds);
  const selected = ids.flatMap((id) => sponsors.find((sponsor) => sponsor.id === id) ?? []);
  const available = sponsors.filter(({ id }) => !ids.includes(id));

  function change(next: string[]) {
    setIds(next);
    markEdited();
  }

  function swap(index: number, other: number) {
    const next = selected.map(({ id }) => id);
    [next[index], next[other]] = [next[other], next[index]];
    change(next);
  }

  return (
    <form {...formProps} className="rounded-lg border bg-card">
      {selected.length > 0 ? (
        <ol className="divide-y">
          {selected.map((sponsor, index) => (
            <li key={sponsor.id} className="flex items-center gap-2 px-5 py-3 sm:gap-4">
              <input type="hidden" name="sponsorId" value={sponsor.id} />
              {sponsor.logo && (
                <span className="flex h-12 w-20 shrink-0 items-center justify-center">
                  <SponsorLogo sponsor={sponsor} />
                </span>
              )}
              <span className="min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]">{sponsor.name}</span>
              <span className="flex shrink-0">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Subir ${sponsor.name}`}
                  disabled={index === 0}
                  onClick={() => swap(index, index - 1)}
                >
                  <ArrowUp aria-hidden />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Bajar ${sponsor.name}`}
                  disabled={index === selected.length - 1}
                  onClick={() => swap(index, index + 1)}
                >
                  <ArrowDown aria-hidden />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Quitar ${sponsor.name} de este torneo`}
                  onClick={() => change(ids.filter((id) => id !== sponsor.id))}
                >
                  <X aria-hidden />
                </Button>
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="p-5 text-muted-foreground">Este torneo no muestra ningún patrocinador.</p>
      )}
      <div className="grid gap-5 border-t p-5">
        {available.length > 0 && (
          <div>
            <p className="mb-2 text-sm font-medium">Añadir a este torneo</p>
            <ul className="flex flex-wrap gap-2">
              {available.map((sponsor) => (
                <li key={sponsor.id}>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-auto min-h-11 whitespace-normal py-2"
                    onClick={() => change([...ids, sponsor.id])}
                  >
                    {sponsor.name}
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <FormFooter label="Guardar patrocinadores" pending={pending} saved={saved} message={message} />
      </div>
    </form>
  );
}
