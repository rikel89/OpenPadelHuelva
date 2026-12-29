import Link from "next/link";
import { ScrollNav } from "@/components/scroll-nav";
import { cn } from "@/lib/utils";

/** Categorías de un torneo como enlaces, con una nota opcional bajo cada una. */
export function CategoryTabs({
  items,
  current,
  label = "Elegir categoría",
}: {
  items: { slug: string; label: string; href: string; note?: string }[];
  current: string;
  label?: string;
}) {
  return (
    <ScrollNav current={current} aria-label={label} className="-mx-1 flex gap-2 overflow-x-auto p-1">
      {items.map((item) => (
        <Link
          key={item.slug}
          href={item.href}
          aria-current={item.slug === current ? "true" : undefined}
          className={cn(
            "flex min-h-11 shrink-0 flex-col justify-center whitespace-nowrap rounded-lg border bg-card px-4 py-2 text-sm",
            item.slug === current ? "border-blue bg-blue text-white" : "text-foreground",
          )}
        >
          <span className="block font-semibold">{item.label}</span>
          {item.note && (
            <span className={cn("block text-xs", item.slug === current ? "text-white/85" : "text-muted-foreground")}>
              {item.note}
            </span>
          )}
        </Link>
      ))}
    </ScrollNav>
  );
}
