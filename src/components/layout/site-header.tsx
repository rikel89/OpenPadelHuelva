import Link from "next/link";
import { UserRound } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { NavLink } from "@/components/nav-link";
import { Button } from "@/components/ui/button";
import { areaOf } from "@/modules/auth/area";
import { getSessionUser } from "@/modules/auth/session";

const link =
  "border-b-2 border-transparent py-1 text-sm font-semibold text-white/85 hover:text-white aria-[current=page]:border-lime aria-[current=page]:text-white";

export async function SiteHeader() {
  const user = await getSessionUser();
  const area = areaOf(user);
  return (
    <header className="on-dark bg-navy pt-[env(safe-area-inset-top)] text-white">
      <div className="mx-auto flex h-18 max-w-6xl items-center justify-between gap-4 px-4 max-[340px]:gap-2 max-[340px]:px-3 md:px-6">
        <Link href="/" aria-label="Open Pádel Huelva, inicio">
          <Logo />
        </Link>
        <nav aria-label="Principal" className="hidden items-center gap-8 md:flex">
          <NavLink href="/" exact className={link}>
            Inicio
          </NavLink>
          <NavLink href="/torneos" className={link}>
            Torneos
          </NavLink>
          {user?.isAdmin && area.href !== "/admin" && (
            <NavLink href="/admin" className={link}>
              Administración
            </NavLink>
          )}
        </nav>
        <Button asChild variant="ghost-dark" className="px-3 max-[380px]:px-1">
          <Link href={area.href}>
            <UserRound aria-hidden className="max-[340px]:hidden" />
            {area.label}
          </Link>
        </Button>
      </div>
    </header>
  );
}
