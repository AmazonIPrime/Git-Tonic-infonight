import { connection } from "next/server";
import { listerLieux, listerTrajets } from "@/lib/data/trajet";
import { Alerte } from "@/components/ui/alerte";
import { Boite } from "@/components/ui/boite";
import { Bouton } from "@/components/ui/bouton";
import { resumerTrajet } from "@/lib/domain/trajet";
import { supprimerUnLieu, supprimerUnTrajet } from "./actions";
import { formaterDistance, formaterDuree } from "./format";
import { Planificateur } from "./planificateur";

const ERREURS: Record<string, string> = {
  trajet: "Trajet non enregistré : il faut un nom et au moins deux points.",
  lieu: "Lieu non enregistré : nom, type et position sont obligatoires.",
};
const VIDE = "rounded-2xl border border-dashed border-ligne-forte bg-transparent p-6 text-center text-encre-2 shadow-none";

export async function ContenuTrajet({ searchParams }: Readonly<{ searchParams: PageProps<"/trajet">["searchParams"] }>) {
  await connection();
  const { erreur } = await searchParams;
  const lieux = listerLieux();
  const trajets = listerTrajets();
  const message = typeof erreur === "string" ? ERREURS[erreur] : undefined;

  return (
    <>
      {/* Saisie incomplète renvoyée par le serveur : niveau prudence. */}
      {message && <Alerte niveau="prudence">{message}</Alerte>}
      <Planificateur lieux={lieux} traces={trajets.map((t) => ({ id: t.id, points: t.points }))} />

      <section className="mt-10">
        <h2 className="text-xl font-semibold">Trajets enregistrés</h2>
        {trajets.length === 0 && <p className={`mt-4 ${VIDE}`}>Aucun trajet pour l&apos;instant.</p>}
        <ul className="mt-4 space-y-2">
          {trajets.map((t) => {
            const r = resumerTrajet(t.points, new Date(t.creeLe));
            return (
              <Boite as="li" key={t.id} rembourrage="md">
                <p className="font-semibold">{t.nom}</p>
                <p className="text-encre-2">
                  {formaterDistance(r.distanceM)} · +{Math.round(r.deniveleMonteeM)} m / −{Math.round(r.deniveleDescenteM)} m · environ{" "}
                  {formaterDuree(r.dureeH)} de marche
                </p>
                {r.altitudesIncompletes && <p className="text-sm text-encre-3">Altitudes en partie indisponibles : durée calculée sans la pente sur ces tronçons.</p>}
                <form action={supprimerUnTrajet}>
                  <input type="hidden" name="id" value={t.id} />
                  <Bouton variante="danger" type="submit" className="mt-3">
                    Supprimer
                  </Bouton>
                </form>
              </Boite>
            );
          })}
        </ul>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-semibold">Lieux</h2>
        {lieux.length === 0 && <p className={`mt-4 ${VIDE}`}>Aucun lieu : pose ton camp et tes hélisurfaces sur la carte.</p>}
        <ul className="mt-4 space-y-2">
          {lieux.map((l) => (
            <Boite as="li" key={l.id} rembourrage="md" className="flex items-center justify-between gap-3">
              <span>
                {l.nom} ({l.type})
              </span>
              <form action={supprimerUnLieu}>
                <input type="hidden" name="id" value={l.id} />
                <Bouton variante="danger" type="submit">
                  Supprimer
                </Bouton>
              </form>
            </Boite>
          ))}
        </ul>
      </section>
    </>
  );
}
