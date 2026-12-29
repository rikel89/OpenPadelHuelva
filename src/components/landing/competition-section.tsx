import { cn } from "@/lib/utils";
import { Toggle } from "./toggle";
import styles from "./landing.module.css";

const STEPS = [
  { title: "Forma tu pareja", text: "Inscripción conjunta en la categoría adecuada." },
  { title: "Descubre el sorteo", text: "Consulta cruces, horarios y pistas publicados." },
  { title: "Sigue tu recorrido", text: "Resultados y evolución de la pareja en cada ronda." },
];

type Round = { name: string; matches: [string, string?][] };

const MAIN: Round[] = [
  {
    name: "Cuartos",
    matches: [
      ["Pareja A", "Pareja B"],
      ["Pareja C", "Pareja D"],
      ["Pareja E", "Pareja F"],
      ["Pareja G", "Pareja H"],
    ],
  },
  {
    name: "Semifinales",
    matches: [
      ["Ganador 1", "Ganador 2"],
      ["Ganador 3", "Ganador 4"],
    ],
  },
  { name: "Final", matches: [["Finalista 1", "Finalista 2"]] },
];

const CONSOLATION: Round[] = [
  {
    name: "Primera ronda",
    matches: [
      ["Perdedor 1", "Perdedor 2"],
      ["Perdedor 3", "Perdedor 4"],
    ],
  },
  { name: "Final", matches: [["Finalista 1", "Finalista 2"]] },
  { name: "Campeón", matches: [["Por decidir"]] },
];

function ExampleBracket({ rounds }: { rounds: Round[] }) {
  return (
    <div className={styles.bracket}>
      {rounds.map(({ name, matches }) => (
        <div key={name} className={styles.round}>
          <div className={styles.roundLabel}>{name}</div>
          <div className={styles.roundContent}>
            {matches.map(([one, two]) => (
              <div key={one} className={styles.match}>
                <strong>{one}</strong>
                {two && <span>{two}</span>}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function CompetitionSection() {
  return (
    <section id="competicion" className={cn(styles.section, styles.dark, "on-dark")}>
      <div className={cn(styles.wrap, styles.competition)}>
        <div>
          <div className={cn(styles.kicker, styles.kickerLight)}>Formato de competición</div>
          <h2>
            Que cada partido
            <br />
            cuente.
          </h2>
          <p className={styles.competitionIntro}>
            Cuadros de eliminación directa por categoría, con un cuadro de consolación para seguir compitiendo
            después del primer encuentro.
          </p>
          <ol>
            {STEPS.map(({ title, text }, index) => (
              <li key={title} className={styles.step}>
                <b aria-hidden>{index + 1}</b>
                <div>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className={styles.bracketCard}>
          <div className={styles.bracketTop}>
            <div>
              <small>EJEMPLO DE CUADRO</small>
              <h3>5ª Masculina</h3>
            </div>
            <span className={styles.sample}>Demostración</span>
          </div>
          <Toggle
            dark
            label="Cuadro de ejemplo"
            options={[
              { id: "main", label: "Absoluto", content: <ExampleBracket rounds={MAIN} /> },
              { id: "consolation", label: "Consolación", content: <ExampleBracket rounds={CONSOLATION} /> },
            ]}
          />
          <p className={styles.note}>Ejemplo visual con parejas ficticias; no corresponde a un sorteo real.</p>
        </div>
      </div>
    </section>
  );
}
