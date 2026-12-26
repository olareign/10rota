import type { Metadata } from "next";
import { Gate } from "@/components/app/gate";
import { NewPasswordForm } from "@/components/app/sign-in";

export const metadata: Metadata = { title: "Choose a password", robots: { index: false }, referrer: "no-referrer" };
export default function NewPassword() {
  return (
    <Gate>
      <NewPasswordForm />
    </Gate>
  );
}
