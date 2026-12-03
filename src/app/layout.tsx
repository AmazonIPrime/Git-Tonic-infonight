import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Assistant explorateur",
  description: "Assistance numérique d'un explorateur en conditions extrêmes",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <header className="border-b px-6 py-3">
          <nav aria-label="Navigation principale" className="flex gap-6">
            <Link href="/">Accueil</Link>
            <Link href="/sortie">Préparer une sortie</Link>
          </nav>
        </header>
        <main className="flex-1 px-6 py-6">{children}</main>
      </body>
    </html>
  );
}
