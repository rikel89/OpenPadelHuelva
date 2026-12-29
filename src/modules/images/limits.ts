/** Lo que admite el servidor por imagen. Vercel no acepta peticiones de más de 4,5 MB. */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

export const UPLOAD_TYPES = ["image/jpeg", "image/png", "image/webp"];

export type StoredImage = { id: string; width: number; height: number };

/** La extensión hace que proxy.ts no compruebe la sesión al servirla. */
export const imageUrl = (id: string) => `/imagenes/${id}.webp`;
