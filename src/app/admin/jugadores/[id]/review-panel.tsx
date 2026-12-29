"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { reviewSubmission } from "@/modules/players/admin-actions";

type Review = {
  registrationId: string;
  slot: 1 | 2;
  origin: string;
  differences: { label: string; profile: string; submitted: string }[];
};

/** Datos que se escribieron en una inscripción y no coinciden con la ficha. */
export function ReviewPanel({ review }: { review: Review }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();

  const resolve = (keep: "profile" | "submitted") =>
    startTransition(async () => {
      setError(undefined);
      const result = await reviewSubmission({ registrationId: review.registrationId, slot: review.slot, keep });
      if (result.status === "error") setError(result.message);
    });

  return (
    <li className="rounded-lg border bg-card p-5">
      <p className="font-semibold">{review.origin}</p>
      <dl className="mt-3 grid gap-3 text-sm">
        {review.differences.map(({ label, profile, submitted }) => (
          <div key={label} className="grid gap-x-6 gap-y-1 sm:grid-cols-[8rem_1fr_1fr]">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="break-words">
              En la ficha: <strong className="tabular-nums">{profile}</strong>
            </dd>
            <dd className="break-words">
              En la inscripción: <strong className="tabular-nums">{submitted}</strong>
            </dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button type="button" variant="outline" disabled={pending} onClick={() => resolve("profile")}>
          Dejar la ficha como está
        </Button>
        <Button type="button" variant="outline" disabled={pending} onClick={() => resolve("submitted")}>
          Usar los de la inscripción
        </Button>
      </div>
      <p role="status" className="mt-3 text-sm font-medium text-destructive empty:hidden">
        {error}
      </p>
    </li>
  );
}
