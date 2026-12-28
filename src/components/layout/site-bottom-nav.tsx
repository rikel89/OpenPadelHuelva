import { House, Trophy, UserRound } from "lucide-react";
import { BottomNav } from "@/components/nav-link";

export function SiteBottomNav() {
  return (
    <BottomNav
      label="Secciones"
      items={[
        { href: "/", label: "Inicio", icon: <House aria-hidden />, exact: true },
        { href: "/torneos", label: "Torneos", icon: <Trophy aria-hidden /> },
        { href: "/mi", label: "Mi competición", icon: <UserRound aria-hidden /> },
      ]}
    />
  );
}
