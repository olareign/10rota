"use client";

import { useRouter } from "next/navigation";
import { Button, useTalk } from "@/components/ui";
import { openSample } from "@/lib/actions";

/** Opens a fresh sample shop and says so when it can't. */
export function useSample() {
  const router = useRouter();
  const { confirm, toast } = useTalk();
  return async () => {
    try {
      let got = await openSample(false);
      if ("signedInAs" in got) {
        const yes = await confirm({
          title: "Open the sample shop?",
          text: `You’ll be signed out of ${got.signedInAs}. Everything there stays safe, and you can sign in again.`,
          yes: "Open sample shop",
        });
        if (!yes) return;
        got = await openSample(true);
      }
      if (got.ok) router.push("/app");
      else if ("error" in got) toast(got.error);
    } catch {
      toast("We couldn’t reach 10rota. Check your connection and try again.");
    }
  };
}

/** One tap into the sample business, as its owner. */
export const SampleButton = ({ plain }: { plain?: boolean }) => (
  <Button {...(plain ? { look: "plain" as const } : { className: "big" })} onClick={useSample()}>
    Try the sample shop
  </Button>
);
