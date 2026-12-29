import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, ClipboardList, ExternalLink, House, KeyRound, LogOut, Mail, Network, Trophy, UsersRound } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { BottomNav, NavLink } from "@/components/nav-link";
import { Button } from "@/components/ui/button";
import { signOut } from "@/modules/auth/actions";
import { requireAdmin } from "@/modules/auth/session";

export const metadata: Metadata = {
  title: { default: "Administración", template: "%s | Administración" },
  robots: { index: false },
};

const SECTIONS = [
  { href: "/admin", label: "Resumen", icon: <House aria-hidden />, exact: true },
  { href: "/admin/torneos", label: "Torneos", icon: <Trophy aria-hidden /> },
  { href: "/admin/inscripciones", label: "Inscripciones", icon: <ClipboardList aria-hidden /> },
  { href: "/admin/cuadros", label: "Cuadros", icon: <Network aria-hidden /> },
  { href: "/admin/horarios", label: "Horarios", icon: <CalendarClock aria-hidden /> },
  { href: "/admin/jugadores", label: "Jugadores", icon: <UsersRound aria-hidden /> },
];
/** En el móvil no cabe en la barra: se llega desde el resumen. */
const EMAILS = { href: "/admin/avisos", label: "Avisos", icon: <Mail aria-hidden />, exact: false };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdmin();
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[15rem_1fr]">
      <aside className="on-dark flex items-center justify-between bg-navy px-4 pb-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] text-white md:sticky md:top-0 md:h-dvh md:flex-col md:items-stretch md:px-3 md:py-6">
        <Link href="/" aria-label="Ir a la web pública" className="md:px-3">
          <Logo />
        </Link>
        <nav aria-label="Administración" className="mt-10 hidden flex-1 md:block">
          <ul className="grid gap-1">
            {[...SECTIONS, EMAILS].map((section) => (
              <li key={section.href}>
                <NavLink
                  href={section.href}
                  exact={section.exact}
                  className="flex h-11 items-center gap-3 rounded-lg px-3 text-white/85 hover:bg-white/10 aria-[current=page]:bg-blue aria-[current=page]:font-semibold aria-[current=page]:text-white [&_svg]:size-5"
                >
                  {section.icon}
                  {section.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <Link
          href="/"
          className="flex h-11 items-center gap-3 rounded-lg px-3 text-white/85 hover:bg-white/10 max-md:ml-auto max-md:text-sm max-[360px]:gap-2 max-[360px]:px-1 md:mb-3 [&_svg]:size-5"
        >
          <ExternalLink aria-hidden />
          <span className="max-[360px]:sr-only">Ver la web</span>
        </Link>
        <form action={signOut} className="flex items-center gap-2 md:border-t md:border-white/20 md:pt-4">
          <span className="hidden min-w-0 flex-1 truncate px-3 text-sm text-white/85 md:block">
            {user.email}
          </span>
          {/* En el móvil no cabe: se llega desde el resumen. */}
          <Button asChild variant="ghost-dark" size="icon" className="max-md:hidden">
            <Link href="/acceso/contrasena?next=/admin" aria-label="Cambiar contraseña" title="Cambiar contraseña">
              <KeyRound aria-hidden />
            </Link>
          </Button>
          <Button type="submit" variant="ghost-dark" size="icon" aria-label="Cerrar sesión">
            <LogOut aria-hidden />
          </Button>
        </form>
      </aside>
      <main id="contenido" className="min-w-0 px-4 pb-28 pt-8 md:px-8 md:pb-12">
        <div className="mx-auto max-w-6xl has-data-wide:max-w-[96rem]">{children}</div>
      </main>
      <BottomNav label="Administración" items={SECTIONS} />
    </div>
  );
}
