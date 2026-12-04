"use client";

import { Bouton } from "@/components/ui/bouton";
import { Boussole } from "./boussole";

/**
 * Commandes du mode immersif, sous la consigne : « Recentrer » à gauche quand l'utilisateur a déplacé la carte (le
 * suivi est coupé), boussole à droite.
 */
export function CommandesImmersives({
  capCarte,
  nordEnHaut,
  surBasculerNord,
  suivre,
  surRecentrer,
}: Readonly<{ capCarte: number | null; nordEnHaut: boolean; surBasculerNord: () => void; suivre: boolean; surRecentrer: () => void }>) {
  return (
    <div className="flex items-center justify-between gap-3">
      {suivre ? (
        <span />
      ) : (
        <Bouton variante="primaire" icone="localiser" onClick={surRecentrer} className="pointer-events-auto shadow-md">
          Recentrer
        </Bouton>
      )}
      <Boussole capCarte={capCarte} nordEnHaut={nordEnHaut} surBasculer={surBasculerNord} />
    </div>
  );
}
