import { cn } from "@/lib/utils";
import { ACCENT_PATH, ISOTYPE_PATH, WORDMARK_PATH } from "./logo-paths";

export function Isotype({ className, title }: { className?: string; title?: string }) {
  return (
    <svg
      viewBox="0 0 83 76"
      className={cn("fill-current", className)}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <path fillRule="evenodd" d={ISOTYPE_PATH} />
    </svg>
  );
}

/** Versión horizontal: isotipo a la izquierda y nombre oficial a la derecha. */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 text-white", className)}>
      <Isotype className="h-9 w-auto shrink-0" />
      <svg viewBox="0 0 305 65" className="h-7 w-auto" role="img" aria-label="Open Pádel Huelva">
        <path className="fill-current" fillRule="evenodd" d={WORDMARK_PATH} />
        <path className="fill-lime" d={ACCENT_PATH} />
      </svg>
    </span>
  );
}
