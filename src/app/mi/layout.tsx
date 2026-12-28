import { SiteBottomNav } from "@/components/layout/site-bottom-nav";
import { SiteHeader } from "@/components/layout/site-header";

export default function PlayerLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh pb-20 md:pb-0">
      <SiteHeader />
      <main id="contenido">{children}</main>
      <SiteBottomNav />
    </div>
  );
}
