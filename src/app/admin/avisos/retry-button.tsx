"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { retryEmails } from "@/modules/notifications/actions";

export function RetryButton({ tournamentId }: { tournamentId: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function run() {
    setError(null);
    startTransition(async () => {
      const result = await retryEmails(tournamentId);
      if (result.status === "error") setError(result.message);
    });
  }

  return (
    <div>
      <Button type="button" disabled={pending} onClick={run}>
        {pending ? "Enviando…" : "Enviar ahora"}
      </Button>
      <p role="alert" className="mt-2 text-sm font-medium text-destructive empty:hidden">
        {error}
      </p>
    </div>
  );
}
