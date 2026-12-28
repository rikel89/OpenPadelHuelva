"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Enlace que marca la sección actual con aria-current; el estilo se aplica con `aria-[current=page]:`. */
export function NavLink({
  href,
  exact = false,
  ...props
}: { href: string; exact?: boolean } & Omit<React.ComponentProps<typeof Link>, "href">) {
  const pathname = usePathname();
  const active = exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
  return <Link href={href} aria-current={active ? "page" : undefined} {...props} />;
}

export function BottomNav({
  label,
  items,
}: {
  label: string;
  items: { href: string; label: string; icon: React.ReactNode; exact?: boolean }[];
}) {
  return (
    <nav
      aria-label={label}
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="flex">
        {items.map((item) => (
          <li key={item.href} className="flex-1">
            <NavLink
              href={item.href}
              exact={item.exact}
              className="flex h-16 flex-col items-center justify-center gap-1 border-b-4 border-transparent text-xs max-[400px]:text-[0.6875rem] max-[400px]:tracking-tight text-muted-foreground aria-[current=page]:border-lime aria-[current=page]:font-semibold aria-[current=page]:text-blue [&_svg]:size-5"
            >
              {item.icon}
              {item.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
