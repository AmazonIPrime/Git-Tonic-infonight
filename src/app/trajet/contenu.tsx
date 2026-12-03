import { connection } from "next/server";
import { listerLieux, listerTrajets } from "@/lib/data/trajet";
import { resumerTrajet } from "@/lib/domain/trajet";
import { supprimerUnLieu, supprimerUnTrajet } from "./actions";
import { formaterDistance, formaterDuree } from "./format";
import { Planificateur } from "./planificateur";

const ERREURS: Record<string, string> = {
  trajet: "Trajet non enregistré : il faut un nom et au moins deux points.",
  lieu: "Lieu non enregistré : nom, type et position sont obligatoires.",
};
const BOUTON_SUPPRIMER = "rounded border px-3 py-2";

export async function ContenuTrajet({ searchParams }: Readonly<{ searchParams: PageProps<"/trajet">["searchParams"] }>) {
  await connection();
  const { erreur } = await searchParams;
  const lieux = listerLieux();
  const trajets = listerTrajets();
  const message = typeof erreur === "string" ? ERREURS[erreur] : undefined;

  return (
    <>
      {message && <p role="alert">{message}</p>}
      <Planificateur lieux={lieux} traces={trajets.map((t) => ({ id: t.id, points: t.points }))} />

      <section className="mt-6">
        <h2 className="text-xl font-bold">Trajets enregistrés</h2>
        {trajets.length === 0 && <p>Aucun trajet pour l&apos;instant.</p>}
        <ul className="space-y-2">
          {trajets.map((t) => {
            const r = resumerTrajet(t.points, new Date(t.creeLe));
            return (
              <li key={t.id} className="rounded border p-3">
                <p className="font-bold">{t.nom}</p>
                <p>
                  {formaterDistance(r.distanceM)} · +{Math.round(r.deniveleMonteeM)} m / −{Math.round(r.deniveleDescenteM)} m · environ{" "}
                  {formaterDuree(r.dureeH)} de marche
                </p>
                {r.altitudesIncompletes && <p>Altitudes en partie indisponibles : durée calculée sans la pente sur ces tronçons.</p>}
                <form action={supprimerUnTrajet}>
                  <input type="hidden" name="id" value={t.id} />
                  <button className={BOUTON_SUPPRIMER}>Supprimer</button>
                </form>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="mt-6">
        <h2 className="text-xl font-bold">Lieux</h2>
        {lieux.length === 0 && <p>Aucun lieu : pose ton camp et tes hélisurfaces sur la carte.</p>}
        <ul className="space-y-2">
          {lieux.map((l) => (
            <li key={l.id} className="flex items-center justify-between gap-2 rounded border p-3">
              <span>
                {l.nom} ({l.type})
              </span>
              <form action={supprimerUnLieu}>
                <input type="hidden" name="id" value={l.id} />
                <button className={BOUTON_SUPPRIMER}>Supprimer</button>
              </form>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
