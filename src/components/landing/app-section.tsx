import Link from "next/link";
import { cn } from "@/lib/utils";
import { PhoneDemo } from "./phone-demo";
import styles from "./landing.module.css";

const FEATURES = [
  { title: "Tu inscripción", text: "Estado, compañero y categoría." },
  { title: "Tu próximo partido", text: "Rival, hora, pista y resultado." },
  { title: "Tu competición", text: "Cuadros y trayectoria individual." },
];

export function AppSection({ playerPath }: { playerPath: string }) {
  return (
    <section id="app" className={cn(styles.section, styles.appSection)}>
      <div className={styles.wrap}>
        <div className={styles.sectionHead}>
          <div>
            <div className={styles.kicker}>La experiencia digital</div>
            <h2>
              Todo tu torneo.
              <br />
              En tu bolsillo.
            </h2>
          </div>
          <p>
            Una plataforma pensada para jugadores y organizadores. Accede a tu inscripción, sigue el cuadro y
            consulta cuándo vuelves a pista.
          </p>
        </div>
        <div className={cn(styles.showcase, "on-dark")}>
          <div className={styles.showcaseInfo}>
            <span className={styles.concept}>Vista previa interactiva · Datos ficticios</span>
            <h3>
              Del primer partido
              <br />
              hasta la final.
            </h3>
            <p>
              Consulta lo que importa en cada momento, sin perderte un solo cruce ni un cambio de horario.
            </p>
            <ul className={styles.features}>
              {FEATURES.map(({ title, text }) => (
                <li key={title}>
                  <strong>{title}</strong>
                  <span>{text}</span>
                </li>
              ))}
            </ul>
            <Link href={playerPath} className={cn(styles.btn, styles.lime)}>
              Ver plataforma
            </Link>
          </div>
          <div className={styles.phoneStage}>
            <PhoneDemo />
            <div className={styles.sticker}>
              <span aria-hidden>✓</span>
              <div>
                <strong>Inscripción confirmada</strong>
                <small>Ejemplo de notificación</small>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
