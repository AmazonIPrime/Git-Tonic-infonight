import { Boite } from "@/components/ui/boite";
import { Icone } from "@/components/ui/icones";
import type { AlerteVue } from "@/lib/domain/cockpit-synthese";
import { BoiteCockpit } from "./boite-cockpit";

function LigneAlerte({ alerte }: Readonly<{ alerte: AlerteVue }>) {
  const danger = alerte.niveau === "danger";
  return (
    <Boite as="li" ton={danger ? "danger" : "prudence"} className="grid grid-cols-[auto_1fr] gap-3">
      <Icone nom={danger ? "danger" : "prudence"} className={danger ? "text-danger" : "text-prudence-texte"} />
      <div className="min-w-0">
        <p className="font-semibold">{alerte.titre}</p>
        {alerte.detail && <p>{alerte.detail}</p>}
        <p className="mt-0.5 text-sm text-encre-2">
          {alerte.source}, {alerte.quand}
        </p>
      </div>
    </Boite>
  );
}

/** Alertes actives (météo, robots, protocoles), chacune avec sa source et son heure ; `vide` dit ce qui a été vérifié. */
export function BoiteAlertes({ alertes, vide }: Readonly<{ alertes: readonly AlerteVue[]; vide: string }>) {
  return (
    <BoiteCockpit id="alertes" titre="Alertes actives" className="md:col-span-2">
      {alertes.length === 0 ? (
        <p>{vide}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {alertes.map((a) => (
            <LigneAlerte key={a.cle} alerte={a} />
          ))}
        </ul>
      )}
    </BoiteCockpit>
  );
}
