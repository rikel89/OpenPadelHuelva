import Link from "next/link";
import { cn } from "@/lib/utils";

/** Selector de vista o de día, como enlaces. */
export function LinkTabs({
  label,
  items,
  current,
}: {
  label: string;
  items: { key: string; label: string; href: string }[];
  current: string;
}) {
  return (
    <nav aria-label={label} className="-mx-1 flex gap-6 overflow-x-auto border-b px-1">
      {items.map((item) => (
        <Link
          key={item.key}
          href={item.href}
          aria-current={item.key === current ? "true" : undefined}
          className={cn(
            "-mb-px block min-h-11 content-center first-letter:uppercase whitespace-nowrap border-b-4 border-transparent",
            item.key === current ? "border-blue font-semibold text-blue" : "text-muted-foreground",
          )}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
