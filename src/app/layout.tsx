import type { Metadata } from "next";
import Link from "next/link";
import { CHANTIERS } from "@/components/navigation";
import { fraunces, geist } from "@/components/ui/polices";
import "./globals.css";

export const metadata: Metadata = {
  title: "Assistant explorateur",
  description: "Assistance numérique d'un explorateur en conditions extrêmes",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={`${geist.variable} ${fraunces.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <header className="border-b px-6 py-3">
          <nav aria-label="Navigation principale" className="flex flex-wrap gap-x-6 gap-y-2">
            <Link href="/">Accueil</Link>
            {CHANTIERS.map((c) => (
              <Link key={c.href} href={c.href}>
                {c.titre}
              </Link>
            ))}
          </nav>
        </header>
        <main className="flex-1 px-6 py-6">{children}</main>
      </body>
    </html>
  );
}
