import { cn } from "@/lib/utils";

const SHADOWS = [
  "M-40 120 L900 -110",
  "M-40 235 L900 5",
  "M-40 400 L900 130",
  "M-40 610 L900 300",
  "M-40 760 L900 470",
  "M-40 930 L900 600",
  "M250 -40 L-60 900",
];

/**
 * Superficie de pista con la sombra de la valla y la línea lima, tomada de la imagen corporativa.
 * Es el recurso gráfico propio de la marca: se reserva para cabeceras.
 */
export function CourtSurface({
  className,
  line = true,
  children,
}: {
  className?: string;
  line?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("on-dark relative isolate overflow-hidden bg-blue text-white", className)}>
      <svg
        aria-hidden
        viewBox="0 0 800 800"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 -z-10 size-full"
      >
        <defs>
          <linearGradient id="court-shade" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#06172E" stopOpacity=".55" />
            <stop offset=".55" stopColor="#06172E" stopOpacity="0" />
            <stop offset="1" stopColor="#06172E" stopOpacity=".5" />
          </linearGradient>
          <filter id="court-blur" x="-10%" y="-10%" width="120%" height="120%">
            <feGaussianBlur stdDeviation="3.5" />
          </filter>
        </defs>
        <rect width="800" height="800" fill="url(#court-shade)" />
        <g filter="url(#court-blur)" stroke="#06172E" strokeOpacity=".5" fill="none">
          {SHADOWS.map((d, index) => (
            <path key={d} d={d} strokeWidth={index % 3 === 0 ? 13 : 8} />
          ))}
        </g>
      </svg>
      {line && (
        <span
          aria-hidden
          className="absolute -top-8 right-[7%] -z-10 h-[130%] w-2 origin-top -rotate-12 bg-lime md:right-[22%] md:w-3"
        />
      )}
      {children}
    </div>
  );
}
