import type { Metadata } from "next";
import { StartFlow } from "@/components/app/start-flow";
import "@/styles/app.css";

export const metadata: Metadata = { title: "Start free" };
export default function Start() {
  return <StartFlow />;
}
