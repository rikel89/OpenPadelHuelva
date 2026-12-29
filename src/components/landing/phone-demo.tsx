"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import styles from "./landing.module.css";

function DemoMatch({ heading, footer }: { heading: string; footer: string }) {
  return (
    <div className={cn(styles.demoCard, styles.demoMatch)}>
      <small>{heading}</small>
      <div className={styles.rivals}>
        <strong>Pareja A / B</strong>
        <span>VS</span>
        <strong>Pareja C / D</strong>
      </div>
      <div className={styles.demoPlay}>
        <small>{footer}</small>
        <strong>Pista 3</strong>
      </div>
    </div>
  );
}

function DemoCard({ label, title, detail }: { label?: string; title: string; detail: string }) {
  return (
    <div className={styles.demoCard}>
      {label && <small>{label}</small>}
      <strong>{title}</strong>
      <small>{detail}</small>
    </div>
  );
}

const VIEWS = [
  {
    id: "inicio",
    label: "Inicio",
    icon: "⌂",
    content: (
      <>
        <h4>Mi competición</h4>
        <div className={styles.demoStatus}>✓ Inscripción confirmada</div>
        <DemoCard title="Pareja A / Pareja B" detail="5ª Masculina · Ejemplo" />
        <DemoMatch heading="PRÓXIMO PARTIDO" footer="Sábado · 12:00" />
        <div className={styles.demoCard}>
          <strong>Progreso en el torneo</strong>
          <div className={styles.demoLine}>
            <b>✓</b> Cuartos <span>—</span> Semis <span>—</span> Final
          </div>
        </div>
      </>
    ),
  },
  {
    id: "cuadro",
    label: "Cuadros",
    icon: "☷",
    content: (
      <>
        <h4>Cuadro absoluto</h4>
        <div className={styles.demoStatus}>5ª Masculina · Demostración</div>
        <DemoCard label="CUARTOS DE FINAL" title="Pareja A / B" detail="Pareja C / D · 12:00" />
        <DemoCard label="SEMIFINAL" title="Ganador del partido 1" detail="Ganador del partido 2" />
        <DemoCard label="FINAL" title="Por decidir" detail="Rivales y horario pendientes" />
      </>
    ),
  },
  {
    id: "partidos",
    label: "Partidos",
    icon: "▤",
    content: (
      <>
        <h4>Mis partidos</h4>
        <div className={styles.demoStatus}>Calendario de ejemplo</div>
        <DemoMatch heading="SÁBADO · 12:00" footer="Cuartos de final" />
        <DemoCard
          label="PRÓXIMAS RONDAS"
          title="Semifinal o consolación"
          detail="Según resultado confirmado"
        />
      </>
    ),
  },
];

/** Teléfono de muestra. Todos los datos son ficticios y no se consulta nada. */
export function PhoneDemo() {
  const [active, setActive] = useState(VIEWS[0].id);
  return (
    <div role="group" aria-label="Demostración interactiva de la aplicación" className={styles.phone}>
      <div aria-hidden className={styles.phoneTop}>
        <span>9:41</span>
        <span>●●● ▮</span>
      </div>
      <div className={styles.phoneBrand}>
        <span>OPEN PÁDEL</span>
        <small>HUELVA</small>
      </div>
      <div className={styles.demoScreen}>{VIEWS.find(({ id }) => id === active)?.content}</div>
      <div role="group" aria-label="Vistas de la demostración" className={styles.phoneNav}>
        {VIEWS.map(({ id, label, icon }) => (
          <button key={id} type="button" aria-pressed={id === active} onClick={() => setActive(id)}>
            <span aria-hidden>{icon}</span>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
