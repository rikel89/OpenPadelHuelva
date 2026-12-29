"use client";

import Link from "next/link";
import { useState } from "react";
import { cn } from "@/lib/utils";
import styles from "./landing.module.css";

const SECTIONS = [
  { href: "#torneos", label: "Torneos" },
  { href: "#competicion", label: "Competición" },
  { href: "#app", label: "La plataforma" },
  { href: "#preguntas", label: "Preguntas frecuentes" },
];

/** Navegación por secciones; en móvil se abre con un botón. */
export function HeaderMenu({ showAdmin }: { showAdmin: boolean }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const closeOnEscape = (event: React.KeyboardEvent) => event.key === "Escape" && close();
  return (
    <>
      <button
        type="button"
        className={styles.menuToggle}
        aria-label={open ? "Cerrar menú" : "Abrir menú"}
        aria-expanded={open}
        aria-controls="menu"
        onClick={() => setOpen(!open)}
        onKeyDown={closeOnEscape}
      >
        <span aria-hidden>{open ? "×" : "☰"}</span>
      </button>
      <nav
        id="menu"
        aria-label="Principal"
        className={cn(styles.nav, open && styles.navOpen)}
        onKeyDown={closeOnEscape}
      >
        {SECTIONS.map(({ href, label }) => (
          <a key={href} href={href} onClick={close}>
            {label}
          </a>
        ))}
        {showAdmin && <Link href="/admin">Administración</Link>}
      </nav>
    </>
  );
}
