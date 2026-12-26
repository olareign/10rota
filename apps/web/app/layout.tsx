import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { TalkProvider } from "@/components/ui";
import "@/styles/tokens.css";
import "@/styles/motion.css";
import "@/styles/ui.css";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Tenrota: hire AI staff for your business", template: "%s | Tenrota" },
  description: "AI staff that make your posts and find people who want to buy. Nothing goes out until you approve it.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

/* Sets the theme before the first paint, so the page never flashes the wrong one. */
const THEME = `try{var t=localStorage.getItem("tenrota.theme")}catch(e){}document.documentElement.dataset.theme=t||(matchMedia("(prefers-color-scheme:dark)").matches?"dark":"light")`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={jakarta.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME }} />
      </head>
      <body>
        <TalkProvider>{children}</TalkProvider>
      </body>
    </html>
  );
}
