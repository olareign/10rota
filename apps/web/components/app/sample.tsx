"use client";

import { useRouter } from "next/navigation";
import { useTalk } from "@/components/ui";
import { startDemo, useWorkspace } from "@/lib/workspace";

/** One tap into the sample business, as its owner. It never replaces someone's own records without asking. */
export function SampleButton({ className = "b big" }: { className?: string }) {
  const ws = useWorkspace();
  const router = useRouter();
  const { confirm } = useTalk();
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        if (
          ws &&
          !ws.demo &&
          !(await confirm({
            title: "Open the sample shop?",
            text: `It replaces ${ws.business.name} on this device. Your posts and leads here will be gone.`,
            yes: "Open sample shop",
          }))
        )
          return;
        startDemo();
        router.push("/app");
      }}
    >
      Try the sample shop
    </button>
  );
}
