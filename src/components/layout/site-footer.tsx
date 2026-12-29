import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="border-t text-sm text-muted-foreground">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-3 px-4 py-8 md:px-6">
        <p>Open Pádel Huelva. Torneos de pádel por parejas.</p>
        <nav aria-label="Pie de página" className="flex gap-6 [&_a]:underline [&_a]:underline-offset-4">
          <Link href="/torneos">Torneos</Link>
          <Link href="/#preguntas">Preguntas frecuentes</Link>
          <Link href="/privacidad">Privacidad</Link>
        </nav>
      </div>
    </footer>
  );
}
