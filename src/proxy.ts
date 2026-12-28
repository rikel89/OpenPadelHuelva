import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export function proxy(request: NextRequest) {
  return updateSession(request);
}

// Los avisos de Stripe no llevan sesión: se comprueban por su firma.
export const config = {
  matcher: ["/((?!api/stripe/|_next/static|_next/image|manifest.webmanifest|icons/|.*\\.(?:svg|png|jpg|webp|ico)$).*)"],
};
