import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { getPublicEnv } from "@/lib/env";
import type { Database } from "@/lib/supabase/database.types";

/** Cartel o logotipo. Cada versión tiene su propio id, así que puede guardarse en cachés para siempre. */
export async function GET(_: Request, { params }: RouteContext<"/imagenes/[file]">) {
  const { file } = await params;
  const id = z.uuid().safeParse(file.replace(/\.webp$/, ""));
  if (!id.success) return new Response(null, { status: 404 });

  // Sin cookies: la respuesta es igual para todos y no debe llevar la sesión de nadie.
  const env = getPublicEnv();
  const supabase = createClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const { data, error } = await supabase.rpc("read_image", { p_id: id.data });
  if (error) {
    console.error("read_image", error.code, error.message);
    return new Response(null, { status: 503 });
  }
  if (!data) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(Buffer.from(data, "base64")), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
