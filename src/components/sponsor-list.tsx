import Image from "next/image";
import { cn } from "@/lib/utils";
import { imageUrl, type StoredImage } from "@/modules/images/limits";

type Sponsor = { id: string; name: string; website_url: string | null; logo: StoredImage | null };

/** Logotipo sobre blanco, o el nombre si todavía no hay. */
export function SponsorLogo({ sponsor, className }: { sponsor: Omit<Sponsor, "website_url">; className?: string }) {
  if (!sponsor.logo) {
    return <span className="title text-center text-xl leading-tight [overflow-wrap:anywhere]">{sponsor.name}</span>;
  }
  return (
    <Image
      src={imageUrl(sponsor.logo.id)}
      alt={sponsor.name}
      width={sponsor.logo.width}
      height={sponsor.logo.height}
      sizes="240px"
      className={cn("size-full object-contain", className)}
    />
  );
}

export function SponsorList({ sponsors, className }: { sponsors: Sponsor[]; className?: string }) {
  const box = "flex h-28 items-center justify-center rounded-lg border bg-white p-5";
  return (
    <ul className={cn("grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5", className)}>
      {sponsors.map((sponsor) => (
        <li key={sponsor.id}>
          {sponsor.website_url ? (
            <a
              href={sponsor.website_url}
              target="_blank"
              rel="noopener sponsored"
              className={cn(box, "hover:border-blue")}
            >
              <SponsorLogo sponsor={sponsor} />
            </a>
          ) : (
            <div className={box}>
              <SponsorLogo sponsor={sponsor} />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
