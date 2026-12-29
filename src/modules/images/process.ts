import "server-only";
import sharp from "sharp";
import { MAX_UPLOAD_BYTES } from "./limits";

/** Lado mayor de lo que se guarda. Sobra para verlo a pantalla completa en un móvil. */
const MAX_SIDE = { poster: 1800, logo: 800 };
const FORMATS = ["jpeg", "png", "webp"];

type Result =
  | { status: "ok"; data: { content: string; width: number; height: number } }
  | { status: "empty" }
  | { status: "invalid"; message: string };

const invalid = (message: string): Result => ({ status: "invalid", message });

/**
 * Imagen subida desde el panel, reducida y convertida a WebP. Volver a codificarla comprueba que es
 * una imagen de verdad y retira sus metadatos, como el lugar donde se hizo la foto.
 */
export async function readImage(file: unknown, kind: keyof typeof MAX_SIDE): Promise<Result> {
  if (!(file instanceof File) || file.size === 0) return { status: "empty" };
  if (file.size > MAX_UPLOAD_BYTES) return invalid("Pesa demasiado. Usa una imagen de menos de 4 MB.");
  try {
    const image = sharp(await file.arrayBuffer(), { limitInputPixels: 60_000_000 });
    const { format } = await image.metadata();
    if (!FORMATS.includes(format)) return invalid("Usa una imagen JPG, PNG o WebP.");
    const { data, info } = await image
      .autoOrient()
      .resize({ width: MAX_SIDE[kind], height: MAX_SIDE[kind], fit: "inside", withoutEnlargement: true })
      .webp({ quality: 86 })
      .toBuffer({ resolveWithObject: true });
    return {
      status: "ok",
      data: { content: data.toString("base64"), width: info.width, height: info.height },
    };
  } catch {
    return invalid("No se ha podido leer la imagen. Prueba con otro archivo JPG, PNG o WebP.");
  }
}
