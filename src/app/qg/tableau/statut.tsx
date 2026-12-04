import type { ConstatQg, EtatConsolide } from "@/lib/domain/qg-contrat";
import { Boite } from "@/components/ui/boite";
import { Bouton } from "@/components/ui/bouton";
import { cx } from "@/components/ui/classes";
import { Icone } from "@/components/ui/icones";
import { NIVEAUX } from "@/components/ui/niveaux";
import { messageEnTexte } from "@/lib/domain/qg";
import { Horodatage, MessageQg } from "../horodatage";
import { STATUTS_QG } from "./textes";

export type ProprietesStatut = {
  etat: Pick<EtatConsolide, "statut" | "raison" | "constats">;
  /** Nom de l'opérateur ; vide tant qu'il ne l'a pas donné (la prise en charge est alors impossible). */
  operateur: string;
  /** Clé du constat dont la prise en charge part au serveur. */
  enCours: string | null;
  surPrendreEnCharge: (cle: string) => void;
};

function PriseEnCharge({ constat, operateur, enCours, surPrendreEnCharge }: Readonly<{ constat: ConstatQg } & Omit<ProprietesStatut, "etat">>) {
  if (constat.acquittement) {
    return (
      <p className="flex items-center gap-1.5 text-sm text-encre-2">
        <Icone nom="ok" taille={16} className="text-statut-ok" />
        Pris en charge par {constat.acquittement.par} à <Horodatage date={constat.acquittement.le} jour={false} />
      </p>
    );
  }
  if (constat.gravite !== "alerte") return null;
  return (
    <Bouton
      variante="primaire"
      disabled={operateur === "" || enCours !== null}
      onClick={() => surPrendreEnCharge(constat.cle)}
      aria-label={`Prendre en charge : ${messageEnTexte(constat.message)}`}
      className="self-start"
    >
      {enCours === constat.cle ? "Envoi…" : "Pris en charge"}
    </Bouton>
  );
}

/**
 * Grand statut du QG, lisible d'un coup d'œil : le mot (OK, À SURVEILLER, ALERTE) avec sa forme d'icône, la raison en
 * une phrase, puis les autres constats. Seul le mot est en région d'alerte : la raison contient des minutes qui changent
 * à chaque rafraîchissement, elle ne doit pas être relue sans cesse au lecteur d'écran.
 */
export function Statut({ etat, ...prise }: Readonly<ProprietesStatut>) {
  const style = STATUTS_QG[etat.statut];
  const [premier, ...autres] = etat.constats;
  const principal = premier?.message === etat.raison ? premier : undefined;
  const reste = principal ? autres : etat.constats;
  const alerte = etat.statut === "alerte";
  return (
    <Boite as="section" ton={style.ton} rembourrage="lg" aria-labelledby="titre-statut" className="flex flex-col gap-4">
      <h2 id="titre-statut" className="sr-only">
        État de l&apos;explorateur
      </h2>
      <p
        role="alert"
        aria-live="assertive"
        className={cx(
          "inline-flex items-center gap-3 self-start rounded-xl px-3.5 py-2 text-3xl font-bold tracking-tight md:text-4xl",
          alerte ? "bg-danger-aplat text-white" : NIVEAUX[style.niveau].titre,
        )}
      >
        <Icone nom={NIVEAUX[style.niveau].icone} taille={32} />
        {style.libelle}
      </p>
      <div className="flex flex-col gap-2">
        <p className="text-xl leading-snug font-semibold md:text-2xl">
          <MessageQg message={etat.raison} />
        </p>
        {principal && <PriseEnCharge constat={principal} {...prise} />}
      </div>
      {reste.length > 0 && (
        <ul aria-label="Autres constats" className="flex flex-col divide-y divide-ligne border-t border-ligne">
          {reste.map((c) => (
            <li key={c.cle} className="flex flex-col gap-2 py-3">
              <p className="flex items-start gap-2">
                <Icone nom={c.gravite === "alerte" ? "danger" : "prudence"} className={c.gravite === "alerte" ? "mt-0.5 text-danger" : "mt-0.5 text-prudence-texte"} />
                <span>
                  <span className="sr-only">{c.gravite === "alerte" ? "Alerte : " : "À surveiller : "}</span>
                  <MessageQg message={c.message} />
                </span>
              </p>
              <PriseEnCharge constat={c} {...prise} />
            </li>
          ))}
        </ul>
      )}
    </Boite>
  );
}
