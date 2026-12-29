import { MAX_UPLOAD_BYTES } from "./limits";

const MAX_SIDE = 2400;

/** Reduce en el navegador una imagen que no cabría en el envío. Las demás se quedan como están. */
export async function shrinkToFit(file: File): Promise<File> {
  if (file.size <= MAX_UPLOAD_BYTES) return file;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  // Safari no escribe WebP y devuelve PNG, que puede seguir pesando mucho: entonces, JPEG.
  for (const type of ["image/webp", "image/jpeg"]) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.9));
    if (blob && blob.size <= MAX_UPLOAD_BYTES) return new File([blob], file.name, { type: blob.type });
  }
  throw new Error("La imagen sigue pesando demasiado");
}
