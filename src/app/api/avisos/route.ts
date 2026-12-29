import { timingSafeEqual } from "node:crypto";
import { dispatchEmails } from "@/modules/notifications/dispatch";

/** Para una tarea programada: reintenta los avisos que no salieron en su momento. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const expected = Buffer.from(`Bearer ${secret}`);
  const received = Buffer.from(request.headers.get("authorization") ?? "");
  if (!secret || received.length !== expected.length || !timingSafeEqual(received, expected)) {
    return new Response("No autorizado", { status: 401 });
  }
  return Response.json({ sent: await dispatchEmails() });
}
