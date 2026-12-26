"use client";

import { useRouter } from "next/navigation";
import { Button, useTalk } from "@/components/ui";
import { signOut } from "@/lib/actions";

export function SignOut({ words = "Sign out", look }: { words?: string; look?: "bare" }) {
  const router = useRouter();
  const { toast } = useTalk();
  return (
    <Button
      {...(look && { look })}
      onClick={async () => {
        try {
          await signOut();
          router.push("/");
        } catch {
          toast("We couldn’t sign you out. Check your connection and try again.");
        }
      }}
    >
      {words}
    </Button>
  );
}
