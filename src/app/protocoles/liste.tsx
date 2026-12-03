import Link from "next/link";
import type { ProtocoleResume } from "@/lib/data/protocoles";
import { estUrgent, libelleEcheance, libellePeriodicite, trierParEcheance, type Statut } from "@/lib/domain/protocoles";
import { BOUTON } from "./styles";

const CADRE: Record<Statut, string> = {
  en_retard: "border-4 border-red-600",
  a_refaire: "border-4 border-red-600",
  aujourdhui: "border-4 border-orange-500",
  jamais_fait: "border-2",
  a_venir: "border",
  termine: "border opacity-70",
};

function dernierResultat(p: ProtocoleResume): string {
  if (p.derniereExecution === null) return " Jamais exécuté.";
  return p.dernierConforme ? " Dernière exécution conforme." : " Dernière exécution NON CONFORME.";
}

/** protocoles : seulement ceux en service, les archivés n'entrent ni dans la liste ni dans le bandeau des retards. */
export function ListeProtocoles({ protocoles, maintenant }: Readonly<{ protocoles: ProtocoleResume[]; maintenant: Date }>) {
  if (protocoles.length === 0) {
    return <p>Aucun protocole en service pour l&apos;instant : crée-en un avec le formulaire ci-dessous.</p>;
  }
  const tries = trierParEcheance(protocoles, maintenant);
  const urgents = tries.filter((p) => estUrgent(p.echeance)).length;
  return (
    <section aria-label="Protocoles" className="flex flex-col gap-3">
      {urgents > 0 && (
        <p role="alert" className="rounded border-4 border-red-600 p-3 text-xl font-bold">
          {urgents === 1 ? "1 protocole en retard ou à refaire" : `${urgents} protocoles en retard ou à refaire`}
        </p>
      )}
      <ul className="flex flex-col gap-3">
        {tries.map((p) => (
          <li key={p.id} className={`rounded p-3 ${CADRE[p.echeance.statut]}`}>
            <p className="text-lg font-bold">{p.nom}</p>
            <p className={estUrgent(p.echeance) ? "font-bold text-red-600" : ""}>{libelleEcheance(p.echeance)}</p>
            <p>
              {p.categorie}, {libellePeriodicite(p.periodiciteJours).toLowerCase()}, {p.nombreEtapes} étape(s).
              {dernierResultat(p)}
            </p>
            <Link href={`/protocoles?protocole=${p.id}`} className={`${BOUTON} mt-2 block text-center`}>
              Exécuter {p.nom}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Protocoles archivés, repliés : on peut encore ouvrir leur historique et les réactiver. */
export function ProtocolesArchives({ protocoles }: Readonly<{ protocoles: ProtocoleResume[] }>) {
  if (protocoles.length === 0) return null;
  return (
    <details>
      <summary className="text-lg font-bold">Archivés ({protocoles.length})</summary>
      <ul className="mt-2 flex flex-col gap-3">
        {protocoles.map((p) => (
          <li key={p.id} className="rounded border p-3 opacity-70">
            <p className="font-bold">{p.nom}</p>
            <p>
              {p.categorie}, {libellePeriodicite(p.periodiciteJours).toLowerCase()}.{dernierResultat(p)}
            </p>
            <Link href={`/protocoles?protocole=${p.id}`} className={`${BOUTON} mt-2 block text-center`}>
              Voir {p.nom}
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}
