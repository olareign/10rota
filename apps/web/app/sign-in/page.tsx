import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Gate } from "@/components/app/gate";
import { SignInForm } from "@/components/app/sign-in";
import { whoIsHere } from "@/lib/server";

export const metadata: Metadata = { title: "Sign in" };
export default async function SignIn() {
  const me = await whoIsHere();
  // Someone in a sample shop may be here to sign in to their real business.
  if (me?.email) redirect(me.role === "admin" ? "/admin" : "/app");
  return (
    <Gate>
      <SignInForm />
    </Gate>
  );
}
