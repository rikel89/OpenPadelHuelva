import Link from "next/link";
import { CourtSurface } from "@/components/brand/court-surface";
import { Logo } from "@/components/brand/logo";

export default function AccessLayout({ children }: { children: React.ReactNode }) {
  return (
    <CourtSurface className="flex min-h-dvh flex-col">
      <header className="px-4 py-5 md:px-6">
        <Link href="/" aria-label="Open Pádel Huelva, inicio">
          <Logo />
        </Link>
      </header>
      <main id="contenido" className="flex flex-1 items-center px-4 pb-16 md:justify-center">
        <div className="w-full max-w-md">{children}</div>
      </main>
    </CourtSurface>
  );
}
