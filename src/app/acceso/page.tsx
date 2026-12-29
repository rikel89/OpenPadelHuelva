import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/modules/auth/session";
import { safeNext } from "@/modules/auth/safe-next";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Entrar" };

export default async function AccessPage({ searchParams }: PageProps<"/acceso">) {
  const next = safeNext((await searchParams).next, "");
  const user = await getSessionUser();
  if (user) redirect(next || (user.isAdmin ? "/admin" : "/mi"));

  return (
    <>
      <h1 className="headline text-6xl md:text-7xl">Entra en la pista</h1>
      <SignInForm next={next} />
    </>
  );
}
