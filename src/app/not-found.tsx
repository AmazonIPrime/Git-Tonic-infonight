import type { Metadata } from "next";
import Link from "next/link";
import { CHANTIERS } from "@/components/navigation";

export const metadata: Metadata = { title: "Page introuvable : mauvaise donne" };

const ENSEIGNES = ["♠", "♥", "♦", "♣"];

/** Page 404 aux couleurs du casino : on redistribue les cinq pages de la mission. */
export default function PageIntrouvable() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 text-center">
      <p aria-hidden="true" className="text-6xl">
        🂠
      </p>
      <h1 className="text-2xl font-bold">404 : mauvaise donne</h1>
      <p>Cette page n&apos;est pas dans le paquet. Rien n&apos;est perdu : reprends une carte et repars en mission.</p>
      <ul className="grid w-full grid-cols-2 gap-3">
        {CHANTIERS.map((c, rang) => (
          <li key={c.href}>
            <Link href={c.href} className="flex h-full flex-col items-center justify-center gap-2 rounded-xl border-4 p-4 font-bold">
              <span aria-hidden="true" className="text-3xl">
                {ENSEIGNES[rang % ENSEIGNES.length]}
              </span>
              {c.titre}
            </Link>
          </li>
        ))}
      </ul>
      <Link href="/" className="py-3 underline">
        Revenir à la table (accueil)
      </Link>
    </div>
  );
}
