import type { Metadata, Viewport } from "next";
import { Barre } from "@/components/ui/barre";
import { fraunces, geist } from "@/components/ui/polices";
import { Teleassistance } from "@/components/teleassistance/teleassistance";
import "./globals.css";

export const metadata: Metadata = {
  title: "Assistant explorateur",
  description: "Assistance numérique d'un explorateur en conditions extrêmes",
};

export const viewport: Viewport = { themeColor: "#F5F2EA", colorScheme: "light" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={`${geist.variable} ${fraunces.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <a
          href="#contenu"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[1200] focus:rounded-xl focus:bg-surface focus:px-4 focus:py-3 focus:text-encre focus:shadow-lg"
        >
          Aller au contenu
        </a>
        <Barre />
        <main id="contenu" className="mx-auto w-full max-w-6xl flex-1 px-6 py-8 md:px-8 md:py-12">
          {/* La télé-assistance vit dans le layout : battement, chute et relance suivent toutes les pages. */}
          <Teleassistance />
          {children}
        </main>
      </body>
    </html>
  );
}
