import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { HeaderMenu } from "./header-menu";
import brand from "./assets/brand-horizontal.png";
import styles from "./landing.module.css";

export function Brand() {
  return (
    <a href="#inicio" className={styles.brand} aria-label="Open Pádel Huelva, inicio">
      <Image src={brand} alt="" sizes="242px" quality={90} loading="eager" />
    </a>
  );
}

export function LandingHeader({ playerPath, isAdmin }: { playerPath: string; isAdmin: boolean }) {
  return (
    <header className={cn(styles.header, "on-dark")}>
      <div className={cn(styles.wrap, styles.headInner)}>
        <Brand />
        <HeaderMenu isAdmin={isAdmin} />
        <Link href={playerPath} className={cn(styles.btn, styles.lime)}>
          Área de jugador
        </Link>
      </div>
    </header>
  );
}
