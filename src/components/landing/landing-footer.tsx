import Link from "next/link";
import { cn } from "@/lib/utils";
import { Brand } from "./landing-header";
import styles from "./landing.module.css";

export function ClosingCta({ playerPath }: { playerPath: string }) {
  return (
    <section className={styles.cta}>
      <div className={cn(styles.wrap, styles.ctaInner)}>
        <div>
          <h2>Nos vemos en la pista.</h2>
          <p>Open Pádel Huelva · Tu próxima competición.</p>
        </div>
        <Link href={playerPath} className={cn(styles.btn, styles.navy)}>
          Área de jugador
        </Link>
      </div>
    </section>
  );
}

export function LandingFooter() {
  return (
    <footer className={cn(styles.footer, "on-dark")}>
      <div className={cn(styles.wrap, styles.foot)}>
        <Brand />
        <div>
          Open Pádel Huelva
          <br />
          <span>Huelva, Andalucía</span>
        </div>
        <Link href="/privacidad">Privacidad</Link>
        <a href="#inicio">Volver arriba</a>
      </div>
    </footer>
  );
}
