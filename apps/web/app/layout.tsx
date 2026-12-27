import type { Metadata, Viewport } from "next";
import { Figtree } from "next/font/google";
import { TalkProvider } from "@/components/ui";
import "@/styles/tokens.css";
import "@/styles/motion.css";
import "@/styles/ui.css";

const font = Figtree({ subsets: ["latin", "latin-ext"], variable: "--font", display: "swap" });

export const metadata: Metadata = {
  title: { default: "10rota: hire AI staff for your business", template: "%s | 10rota" },
  description: "AI staff that make your posts and find people who want to buy. Nothing goes out until you approve it.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

/* Sets the theme, the menu and the view before the first paint, so the page never flashes the wrong one. */
const THEME = `try{var t=localStorage.getItem("10rota.theme")}catch(e){}document.documentElement.dataset.theme=t||(matchMedia("(prefers-color-scheme:dark)").matches?"dark":"light");try{["menu","view"].forEach(function(k){var v=localStorage.getItem("10rota."+k);if(v)document.documentElement.dataset[k]=v})}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={font.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME }} />
      </head>
      <body>
        <TalkProvider>{children}</TalkProvider>
      </body>
    </html>
  );
}
