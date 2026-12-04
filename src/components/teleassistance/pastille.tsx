"use client";

import Link from "next/link";
import { textePastille } from "@/lib/domain/qg-telephone";
import { cx } from "@/components/ui/classes";
import { useFileEnvoi } from "./file-envoi";
import { useHorloge } from "./horloge";
import { usePause } from "./reglages-memorises";

/** Route de la page de réglages de l'explorateur. */
export const ROUTE_TELEPHONE = "/qg/telephone";
/**
 * Pages où la pastille se tait : la carte (feuille du bas et contrôles), le QG (tableau de bord), les réglages, et le test
 * de vigilance, dont la zone de réaction occupe l'écran : un pouce fatigué ne doit pas la quitter en la touchant.
 */
const SANS_PASTILLE = new Set(["/carte", "/qg", ROUTE_TELEPHONE, "/qg/vigilance"]);

export function pastilleVisible(chemin: string): boolean {
  return !SANS_PASTILLE.has(chemin);
}

/**
 * Pastille d'état discrète, en bas à gauche : le QG est-il informé ? Un toucher ouvre « Ce téléphone ». Texte seul, pas
 * de point qui clignote ; rien au rendu serveur (l'état vit sur le téléphone).
 */
export function Pastille({ chemin, active }: Readonly<{ chemin: string; active: boolean }>) {
  const maintenantMs = useHorloge();
  const { enAttente, echec, dernierEnvoiMs } = useFileEnvoi();
  const pause = usePause();
  if (maintenantMs === 0 || !pastilleVisible(chemin)) return null;
  const texte = textePastille({ active, pauseJusqua: pause?.jusqua ?? null, enAttente, echec, dernierEnvoiMs, maintenantMs });
  const prudence = active && enAttente > 0 && echec;
  return (
    <Link
      href={ROUTE_TELEPHONE}
      aria-label={`${texte} : réglages de la télé-assistance`}
      className={cx(
        "fixed left-[max(0.75rem,env(safe-area-inset-left))] bottom-[calc(env(safe-area-inset-bottom)+0.75rem)] z-[1000]",
        "inline-flex min-h-11 max-w-[calc(100vw-1.5rem)] items-center rounded-full border px-4 text-sm font-medium no-underline shadow-md",
        prudence ? "border-prudence/60 bg-prudence-fond text-prudence-texte" : "border-ligne bg-surface text-encre-2",
      )}
    >
      <span className="truncate">{texte}</span>
    </Link>
  );
}
