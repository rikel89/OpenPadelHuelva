import { cn } from "@/lib/utils";
import styles from "./landing.module.css";

/** Las respuestas siguen lo que ya hace la aplicación y lo decidido en PENDING_DECISIONS.md. */
const QUESTIONS = [
  {
    question: "¿Cómo me inscribo?",
    answer:
      "Elige el torneo y la categoría y completa los datos de los dos jugadores. La inscripción queda confirmada al enviarla y se paga el día del torneo.",
  },
  {
    question: "¿Puedo cambiar de compañero entre torneos?",
    answer:
      "Sí. Cada jugador conserva su perfil e historial individual. La pareja queda vinculada a la inscripción de ese torneo y categoría.",
  },
  {
    question: "¿Cómo consultaré horarios y cuadros?",
    answer:
      "En la página del torneo, cuando la organización publique el sorteo. Tus partidos, con rival, hora y pista, también estarán en tu área de jugador.",
  },
  {
    question: "¿Cómo se paga la inscripción?",
    answer: "El mismo día del torneo, directamente a la organización. No hay que pagar nada por internet.",
  },
  {
    question: "¿Habrá cuadro de consolación?",
    answer:
      "Sí. Las parejas que pierden su primer partido siguen compitiendo en el cuadro de consolación. Las condiciones de cada torneo se publican en su normativa.",
  },
];

export function FaqSection() {
  return (
    <section id="preguntas" className={styles.section}>
      <div className={cn(styles.wrap, styles.faq)}>
        <div>
          <div className={styles.kicker}>Antes de jugar</div>
          <h2>
            Resolvemos
            <br />
            tus dudas.
          </h2>
          <p className={styles.faqIntro}>Así funcionan los torneos de Open Pádel Huelva.</p>
        </div>
        <div className={styles.accordion}>
          {QUESTIONS.map(({ question, answer }) => (
            <details key={question}>
              <summary>{question}</summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
