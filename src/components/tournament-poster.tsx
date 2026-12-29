import Image from "next/image";
import { imageUrl, type StoredImage } from "@/modules/images/limits";

/** Cartel entero, con su proporción original. El tamaño lo decide `className`. */
export function TournamentPoster({
  poster,
  name,
  sizes,
  className,
  preload,
  loading,
}: {
  poster: StoredImage;
  name: string;
  sizes: string;
  className?: string;
  preload?: boolean;
  loading?: "eager";
}) {
  return (
    <Image
      src={imageUrl(poster.id)}
      alt={`Cartel de ${name}`}
      width={poster.width}
      height={poster.height}
      sizes={sizes}
      preload={preload}
      loading={loading}
      className={className}
    />
  );
}
