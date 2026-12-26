"use client";

import { Account } from "@/components/app/account";
import { PageOf } from "@/components/app/page-of";
import { useHere } from "@/lib/workspace";

export default function MyAccount() {
  const { me } = useHere();
  return <PageOf>{() => <Account me={me} />}</PageOf>;
}
