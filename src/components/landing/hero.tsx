import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";
import hero from "./assets/hero.png";
import styles from "./landing.module.css";

export function Hero({ playerPath }: { playerPath: string }) {
  return (
    <section className={cn(styles.hero, "on-dark")}>
      {/* La foto se recorta por los lados: en móvil hay que pedirla al ancho que ocupa sin recortar. */}
      <Image
        src={hero}
        alt=""
        fill
        sizes="(max-width: 700px) 1050px, (max-width: 1140px) 1140px, 100vw"
        quality={90}
        loading="eager"
        fetchPriority="high"
        className={styles.heroImage}
      />
      <div className={cn(styles.wrap, styles.heroContent)}>
        <div className={styles.eyebrow}>
          <span /> Pádel en Huelva
        </div>
        <h1>
          El pádel
          <br />
          se vive
          <br />
          <em>en la pista.</em>
        </h1>
        <p>
          Tu pareja. Tu categoría. Tu próximo reto.
          <br />
          Descubre los torneos de Open Pádel Huelva y compite a tu nivel.
        </p>
        <div className={styles.actions}>
          <a href="#torneos" className={cn(styles.btn, styles.lime)}>
            Explorar torneos
          </a>
          <Link href={playerPath} className={cn(styles.btn, styles.ghost)}>
            Acceder a la plataforma
          </Link>
        </div>
      </div>
      <div className={styles.heroCaption}>Imagen deportiva ilustrativa</div>
    </section>
  );
}

export function FactsStrip({ categories, genders }: { categories: number; genders: string }) {
  const facts = [
    { mark: categories, title: categories === 1 ? "Categoría" : "Categorías", text: genders },
    { mark: 2, title: "En pareja", text: "La competición empieza juntos" },
    { mark: "KO", title: "Cuadros", text: "Absoluto y consolación" },
    { mark: <span className={styles.stripDot} />, title: "Seguimiento", text: "Horarios y resultados" },
  ];
  return (
    <div className={styles.strip}>
      <ul className={cn(styles.wrap, styles.stripInner)}>
        {facts.map(({ mark, title, text }) => (
          <li key={title} className={styles.stripItem}>
            <span className={styles.stripMark}>{mark}</span>
            <div className={styles.stripText}>
              <strong>{title}</strong>
              <span>{text}</span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
