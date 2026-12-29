"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import styles from "./landing.module.css";

export type ToggleOption = { id: string; label: string; content: React.ReactNode };

/** Botones que cambian el contenido que se ve debajo. Los paneles llegan ya pintados del servidor. */
export function Toggle({
  label,
  options,
  dark = false,
}: {
  label: string;
  options: ToggleOption[];
  dark?: boolean;
}) {
  const [active, setActive] = useState(options[0].id);
  return (
    <>
      <div role="group" aria-label={label} className={cn(styles.tabs, dark && styles.tabsDark)}>
        {options.map(({ id, label: text }) => (
          <button key={id} type="button" aria-pressed={id === active} onClick={() => setActive(id)}>
            {text}
          </button>
        ))}
      </div>
      {options.find(({ id }) => id === active)?.content}
    </>
  );
}
