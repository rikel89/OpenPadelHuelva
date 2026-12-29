import { House, Trophy, UserRound } from "lucide-react";
import { BottomNav } from "@/components/nav-link";
import { areaOf } from "@/modules/auth/area";
import { getSessionUser } from "@/modules/auth/session";

export async function SiteBottomNav() {
  // Sin entrar también se llama «Mi competición»: al pulsar pide la contraseña y sigue hasta allí.
  const user = await getSessionUser();
  const area = user ? areaOf(user) : { href: "/mi", label: "Mi competición" };
  return (
    <BottomNav
      label="Secciones"
      items={[
        { href: "/", label: "Inicio", icon: <House aria-hidden />, exact: true },
        { href: "/torneos", label: "Torneos", icon: <Trophy aria-hidden /> },
        { ...area, icon: <UserRound aria-hidden /> },
      ]}
    />
  );
}
