import Link from "next/link";
import type { ReactNode } from "react";
import { LIBELLES_NIVEAU } from "@/lib/domain/qg";
import type { EtatConsolide } from "@/lib/domain/qg-contrat";
import { BadgeNiveau } from "@/components/ui/badge-niveau";
import { Boite } from "@/components/ui/boite";
import { classesBouton } from "@/components/ui/bouton";
import { Icone } from "@/components/ui/icones";
import { Horodatage } from "../horodatage";
import { MiniGraphique } from "./mini-graphique";
import { LIBELLES_SIGNE, NIVEAUX_CHALEUR, NIVEAUX_VIGILANCE, compter, ilYA, texteBatterie, texteEcart } from "./textes";

const LIEN = "inline-flex min-h-11 items-center font-medium text-encre underline decoration-ligne-forte underline-offset-4 hover:decoration-encre";

/** Boîte de mesure : un titre, une valeur lisible de loin, un détail. */
function Case({ titre, valeur, children }: Readonly<{ titre: string; valeur: ReactNode; children?: ReactNode }>) {
  return (
    <Boite as="section" aria-label={titre} className="flex flex-col gap-2">
      <h3 className="text-sm font-medium text-encre-2">{titre}</h3>
      <div className="text-2xl leading-tight font-semibold">{valeur}</div>
      {children && <div className="flex flex-col gap-1.5 text-sm text-encre-2">{children}</div>}
    </Boite>
  );
}

function Absent({ children }: Readonly<{ children: ReactNode }>) {
  return <span className="text-xl font-medium text-encre-3">{children}</span>;
}

function SigneDeVie({ signe }: Readonly<{ signe: EtatConsolide["dernierSigne"] }>) {
  if (!signe) {
    return (
      <Case titre="Dernier signe de vie" valeur={<Absent>Aucun</Absent>}>
        <p>Ni « Je vais bien », ni mouvement, ni test reçu.</p>
      </Case>
    );
  }
  return (
    <Case titre="Dernier signe de vie" valeur={ilYA(signe.minutesDepuis)}>
      <p>
        {LIBELLES_SIGNE[signe.type]}, le <Horodatage date={signe.date} />
      </p>
    </Case>
  );
}

function Telephone({ telephone }: Readonly<{ telephone: EtatConsolide["telephone"] }>) {
  const { dernierBattement, minutesDepuisBattement, batterie, pause } = telephone;
  if (dernierBattement === null) {
    return (
      <Case titre="Téléphone de l'explorateur" valeur={<Absent>Jamais connecté</Absent>}>
        <p>Aucun envoi reçu : la télé-assistance n&apos;est pas activée sur son téléphone.</p>
      </Case>
    );
  }
  return (
    <Case titre="Téléphone de l'explorateur" valeur={batterie ? texteBatterie(batterie) : <Absent>Batterie indisponible</Absent>}>
      <p>
        Dernier envoi {minutesDepuisBattement === null ? "" : `${ilYA(minutesDepuisBattement)}, `}le <Horodatage date={dernierBattement} />
      </p>
      {batterie === null && <p>Ce navigateur ne donne pas le niveau de batterie.</p>}
      {pause && (
        <p className="font-medium text-encre">
          En pause jusqu&apos;à <Horodatage date={pause.jusqua} jour={false} /> (demandée par l&apos;explorateur).
        </p>
      )}
    </Case>
  );
}

function Chaleur({ chaleur }: Readonly<{ chaleur: EtatConsolide["chaleur"] }>) {
  if (!chaleur) {
    return (
      <Case titre="Risque de coup de chaleur" valeur={<Absent>Pas encore calculé</Absent>}>
        <p>Il faut une position reçue et des constantes saisies.</p>
        <Link href="/sante" className={LIEN}>
          Environnement et santé
        </Link>
      </Case>
    );
  }
  return (
    <Case
      titre="Risque de coup de chaleur"
      valeur={chaleur.niveau ? <BadgeNiveau niveau={NIVEAUX_CHALEUR[chaleur.niveau]}>{chaleur.niveau}</BadgeNiveau> : <Absent>Données insuffisantes</Absent>}
    >
      <p className="text-base font-medium text-encre">{chaleur.titre}</p>
      {chaleur.recommandation && <p>{chaleur.recommandation}</p>}
      <p>
        Calculé le <Horodatage date={chaleur.calculeLe} />.
      </p>
      <Link href="/sante" className={LIEN}>
        Détail de la chaleur
      </Link>
    </Case>
  );
}

function Vigilance({ vigilance }: Readonly<{ vigilance: EtatConsolide["vigilance"] }>) {
  const { dernier } = vigilance;
  const ecart = texteEcart(vigilance);
  return (
    <Case
      titre="Vigilance (temps de réaction)"
      valeur={
        dernier ? (
          <span className="flex flex-wrap items-center gap-2">
            {dernier.tempsMedianMs} ms <BadgeNiveau niveau={NIVEAUX_VIGILANCE[dernier.niveau]}>{LIBELLES_NIVEAU[dernier.niveau]}</BadgeNiveau>
          </span>
        ) : (
          <Absent>Aucun test</Absent>
        )
      }
    >
      {dernier && (
        <p>
          Test du <Horodatage date={dernier.date} />
          {ecart ? ` : ${ecart}.` : "."}
        </p>
      )}
      {dernier && ecart === null && <p>Moyenne personnelle disponible après 4 tests.</p>}
      <MiniGraphique tendance={vigilance} />
    </Case>
  );
}

function Robots({ robots }: Readonly<{ robots: EtatConsolide["robots"] }>) {
  return (
    <Case titre="Robots QrX16 et CH2019" valeur={robots.length === 0 ? <Absent>Aucune alerte</Absent> : compter(robots.length, "alerte")}>
      {robots.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {robots.slice(0, 3).map((r) => (
            <li key={r.id} className="flex items-start gap-1.5 text-encre">
              <Icone nom={r.rouge ? "danger" : "prudence"} taille={16} className={r.rouge ? "mt-0.5 text-danger" : "mt-0.5 text-prudence-texte"} />
              {r.titre}
            </li>
          ))}
        </ul>
      )}
      <Link href="/sante" className={LIEN}>
        Voir les robots
      </Link>
    </Case>
  );
}

function Contacts({ contacts }: Readonly<{ contacts: EtatConsolide["contacts"] }>) {
  if (contacts.liste.length === 0) {
    return (
      <Case titre="Contacts d'urgence" valeur={<Absent>Aucun</Absent>}>
        <p>Aucun contact transmis par le téléphone de l&apos;explorateur.</p>
      </Case>
    );
  }
  return (
    <Case titre="Contacts d'urgence" valeur={compter(contacts.liste.length, "contact")}>
      <ul className="flex flex-col gap-2">
        {contacts.liste.map((c) => (
          <li key={`${c.nom}-${c.telephone}`}>
            <a href={`tel:${c.telephone.replaceAll(/[^\d+]/g, "")}`} className={classesBouton({ pleineLargeur: true })}>
              Appeler {c.nom} ({c.telephone})
            </a>
          </li>
        ))}
      </ul>
      {contacts.misAJourLe && (
        <p>
          Liste reçue le <Horodatage date={contacts.misAJourLe} />.
        </p>
      )}
    </Case>
  );
}

/** Boîtes de mesures du QG : chaque valeur vient d'une source réelle ; sans elle, la boîte le dit. */
export function Mesures({ etat }: Readonly<{ etat: Pick<EtatConsolide, "dernierSigne" | "telephone" | "chaleur" | "vigilance" | "robots" | "contacts"> }>) {
  return (
    <div className="grid grid-cols-1 content-start gap-4 sm:grid-cols-2 md:grid-cols-1 xl:grid-cols-2">
      <SigneDeVie signe={etat.dernierSigne} />
      <Telephone telephone={etat.telephone} />
      <Vigilance vigilance={etat.vigilance} />
      <Chaleur chaleur={etat.chaleur} />
      <Robots robots={etat.robots} />
      <Contacts contacts={etat.contacts} />
    </div>
  );
}
