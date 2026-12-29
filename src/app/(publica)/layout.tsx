import { SiteBottomNav } from "@/components/layout/site-bottom-nav";
import { SiteHeader } from "@/components/layout/site-header";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col pb-20 md:pb-0">
      <SiteHeader />
      <main id="contenido" className="flex-1">
        {children}
      </main>
      <footer className="border-t text-sm text-muted-foreground">
        <p className="mx-auto max-w-6xl px-4 py-8 md:px-6">Open Pádel Tour, el circuito de Open Pádel Huelva.</p>
      </footer>
      <SiteBottomNav />
    </div>
  );
}
