import type { Metadata } from "next";
import { Gate } from "@/components/app/gate";
import { ForgotForm } from "@/components/app/sign-in";

export const metadata: Metadata = { title: "Forgot your password?" };
export default function Forgot() {
  return (
    <Gate>
      <ForgotForm />
    </Gate>
  );
}
