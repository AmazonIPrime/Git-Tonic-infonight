"use client";

import { useId, useState, type ReactNode } from "react";
import { DELAI_REPONSE_MIN, RELANCE_INACTIVITE_MIN, formaterHorodatage } from "@/lib/domain/qg";
import { CADENCE_BATTEMENT } from "@/lib/domain/qg-contrat";
import { DUREES_PAUSE_H, finDePause, pauseEnCours } from "@/lib/domain/qg-telephone";
import { Boite } from "@/components/ui/boite";
import { Bouton } from "@/components/ui/bouton";
import { ChampChoix } from "@/components/ui/champ";
import { BoutonSos } from "./bouton-sos";
import {
  demanderPermissionMouvement,
  lirePosition,
  magasinCapteurs,
  useCapteurs,
  type Capteurs,
} from "./capteurs";
import { envoyerEvenement, magasinFile, useFileEnvoi, viderFile } from "./file-envoi";
import { GestionContactsUrgence } from "./gestion-contacts-urgence";
import { useHorloge } from "./horloge";
import { useMagasin } from "./magasin";
import {
  choixRelance,
  debloquerSonGlobal,
  ecrireTeleassistance,
  magasinPause,
  usePause,
  useRelanceActive,
  useTeleassistanceActive,
} from "./reglages-memorises";

const heure = (date: number | string) => formaterHorodatage(new Date(date), { jour: false });
const MINUTES_BATTEMENT = CADENCE_BATTEMENT.intervalleMs / 60_000;

/** Interrupteur neutre (piste encre une fois allumé), comme celui du mode sombre : jamais de bleu. */
function Interrupteur({
  actif,
  surBascule,
  detail,
  children,
}: Readonly<{ actif: boolean; surBascule: () => void; detail?: string; children: ReactNode }>) {
  const id = useId();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={actif}
      aria-labelledby={`${id}-nom`}
      aria-describedby={detail ? `${id}-detail` : undefined}
      onClick={surBascule}
      className="group flex min-h-14 w-full items-center gap-4 rounded-xl bg-transparent px-1 text-left text-lg font-semibold text-encre"
    >
      <span className="min-w-0 flex-1">
        <span id={`${id}-nom`}>{children}</span>
        {detail && (
          <span id={`${id}-detail`} className="mt-0.5 block text-sm font-normal text-encre-2">
            {detail}
          </span>
        )}
      </span>
      <span aria-hidden="true" className="relative h-8 w-13 shrink-0 rounded-full bg-ligne-forte transition-colors duration-200 group-aria-checked:bg-encre motion-reduce:transition-none">
        <span className="absolute top-1 left-1 size-6 rounded-full bg-surface shadow-sm transition-[translate] duration-200 group-aria-checked:translate-x-5 motion-reduce:transition-none" />
      </span>
    </button>
  );
}

/** Un seul geste allume tout : capteur de mouvement (iOS d'abord, avant tout await), son, GPS ; l'écran reste allumé. */
function Activation() {
  const active = useTeleassistanceActive();
  const relance = useRelanceActive();
  const [message, setMessage] = useState("");

  function activer() {
    const mouvement = demanderPermissionMouvement();
    const son = debloquerSonGlobal();
    ecrireTeleassistance(true);
    void lirePosition();
    void Promise.all([mouvement, son]).then(([m, s]) => {
      const remarques = [
        m === "refuse" && "Capteur de mouvement refusé : ni la chute ni le mouvement ne seront détectés.",
        s === "impossible" && "Pas de son sur ce navigateur : seule la vibration t'alertera.",
      ].filter((r): r is string => typeof r === "string");
      setMessage(remarques.join(" ") || "Télé-assistance active : le QG reçoit tes nouvelles.");
    });
  }

  function basculer() {
    if (active) {
      ecrireTeleassistance(false);
      setMessage("Télé-assistance arrêtée : le QG ne reçoit plus rien de ce téléphone.");
      return;
    }
    activer();
  }

  return (
    <Boite as="section" aria-labelledby="titre-activation" rembourrage="lg" className="flex flex-col gap-3">
      <h2 id="titre-activation" className="sr-only">
        Activation
      </h2>
      <Interrupteur actif={active} surBascule={basculer}>
        Télé-assistance active
      </Interrupteur>
      <p className="text-encre-2">
        {active
          ? `Le QG reçoit ta position, ta batterie et ton activité toutes les ${MINUTES_BATTEMENT} min (plus tôt si tu bouges ou si le réseau revient), même hors réseau : tout part au retour du réseau.`
          : "Active-la au départ : le téléphone demandera l'accès au GPS et au capteur de mouvement, puis préviendra le QG tout seul."}
      </p>
      {active && (
        <Interrupteur
          actif={relance}
          surBascule={() => choixRelance.ecrire(!relance)}
          detail={`Après ${RELANCE_INACTIVITE_MIN} min sans mouvement ni toucher ; sans réponse en ${DELAI_REPONSE_MIN} min, le QG est alerté.`}
        >
          <span className="text-base">Relance « Tout va bien ? »</span>
        </Interrupteur>
      )}
      <p role="status" aria-label="État de la télé-assistance" className="font-medium empty:hidden">
        {message}
      </p>
    </Boite>
  );
}

/** « Je vais bien » : un check-in, mis en file comme tout le reste. */
function JeVaisBien() {
  const file = useMagasin(magasinFile);
  const { echec } = useFileEnvoi();
  const [dernier, setDernier] = useState<{ id: string; ms: number } | null>(null);

  function signaler() {
    const ms = Date.now();
    setDernier({ id: envoyerEvenement("checkin", { position: magasinCapteurs.lire().position, date: ms }), ms });
  }

  let retour = "";
  if (dernier) {
    const enFile = file.some((e) => e.donnee.id === dernier.id);
    if (!enFile) retour = `Reçu par le QG (envoyé à ${heure(dernier.ms)}).`;
    else retour = echec ? "Pas de réseau : ton « Je vais bien » partira dès son retour." : "Envoi au QG…";
  }
  return (
    <div className="flex flex-col gap-2">
      <Bouton variante="primaire" taille="lg" pleineLargeur className="min-h-16 text-xl sm:min-h-16 sm:text-xl" onClick={signaler}>
        Je vais bien
      </Bouton>
      <p role="status" className="text-encre-2 empty:hidden">
        {retour}
      </p>
    </div>
  );
}

/** « Je suis au camp » : la télé-assistance se met en pause 12 h au plus (pas de relance ni d'alerte d'inactivité). */
function PauseCamp() {
  const pause = usePause();
  const maintenant = useHorloge();
  const [heures, setHeures] = useState(8);
  const enCours = pause !== null && maintenant !== 0 && pauseEnCours(pause, maintenant);

  function mettreEnPause() {
    const debut = Date.now();
    const jusqua = finDePause(debut, heures);
    const id = envoyerEvenement("pause", { date: debut, jusqua, position: magasinCapteurs.lire().position });
    magasinPause.ecrire({ id, depuis: new Date(debut).toISOString(), jusqua });
  }

  function reprendre() {
    envoyerEvenement("reprise", { position: magasinCapteurs.lire().position });
    magasinPause.ecrire(null);
  }

  return (
    <Boite as="section" aria-labelledby="titre-pause" className="flex flex-col gap-3">
      <h2 id="titre-pause" className="text-lg font-semibold">
        Au camp
      </h2>
      {enCours ? (
        <>
          <p>
            Télé-assistance en pause jusqu&apos;à <strong>{heure(pause.jusqua)}</strong> : pas de relance, et le QG sait que tu
            te reposes. Le SOS et la détection de chute restent actifs.
          </p>
          <Bouton variante="secondaire" pleineLargeur onClick={reprendre}>
            Reprendre maintenant
          </Bouton>
        </>
      ) : (
        <>
          <p className="text-encre-2">Au repos, mets la télé-assistance en pause : le QG ne s&apos;alarmera pas de ton immobilité.</p>
          <ChampChoix libelle="Durée de la pause" value={heures} onChange={(e) => setHeures(Number(e.target.value))}>
            {DUREES_PAUSE_H.map((h) => (
              <option key={h} value={h}>
                {maintenant === 0 ? `${h} h` : `${h} h (jusqu'à ${heure(finDePause(maintenant, h))})`}
              </option>
            ))}
          </ChampChoix>
          <Bouton variante="secondaire" pleineLargeur onClick={mettreEnPause}>
            Je suis au camp
          </Bouton>
        </>
      )}
    </Boite>
  );
}

const TEXTES_GPS: Record<Capteurs["gps"], string> = {
  inconnu: "Pas encore relevé",
  actif: "Position reçue",
  recherche: "Recherche du signal GPS…",
  refuse: "Accès à la position refusé : autorise-le dans les réglages du navigateur",
  indisponible: "Indisponible sur ce navigateur",
};
const TEXTES_MOUVEMENT: Record<Capteurs["mouvement"], string> = {
  inconnu: "En attente du capteur",
  actif: "Actif",
  a_autoriser: "À autoriser",
  refuse: "Accès refusé : ni chute ni mouvement détectés",
  indisponible: "Indisponible sur ce téléphone ou ce navigateur",
};
const TEXTES_CHUTE: Record<Capteurs["chute"], string> = {
  inconnu: "En attente du capteur",
  actif: "Active",
  indisponible: "Indisponible : ce téléphone ne donne pas l'accélération avec gravité",
};
const TEXTES_ECRAN: Record<Capteurs["ecran"], string> = {
  attente: "En attente",
  actif: "Gardé allumé",
  refuse: "Le téléphone refuse (économie d'énergie ?) : écran verrouillé, tout reprend au retour sur l'appli",
  indisponible: "Ce navigateur ne sait pas le garder allumé : écran verrouillé, tout reprend au retour sur l'appli",
};

function texteGps(c: Capteurs): string {
  if (c.gps !== "actif" || c.position === null) return TEXTES_GPS[c.gps];
  const precision = c.position.precisionM === null ? "" : `, ± ${c.position.precisionM} m`;
  return `Relevée à ${heure(c.position.mesureeLe)}${precision}`;
}

function texteBatterie(b: Capteurs["batterie"]): string {
  if (b === null) return "Pas encore lue";
  if (b === "indisponible") return "Indisponible sur ce navigateur";
  return `${Math.round(b.niveau * 100)} %${b.enCharge ? ", en charge" : ""}`;
}

function Ligne({ libelle, children }: Readonly<{ libelle: string; children: ReactNode }>) {
  return (
    <div className="flex flex-col gap-0.5 py-2.5 sm:flex-row sm:justify-between sm:gap-4">
      <dt className="text-sm font-medium text-encre-2">{libelle}</dt>
      <dd className="sm:text-right">{children}</dd>
    </div>
  );
}

/** Ce que le téléphone sait vraiment (capteurs réels), et ce qui attend le réseau. */
function EtatTelephone() {
  const capteurs = useCapteurs();
  const { enAttente, echec, dernierEnvoiMs } = useFileEnvoi();
  let envois = "Tout est transmis";
  if (enAttente > 0) envois = echec ? `${enAttente} en attente (pas de réseau)` : `${enAttente} en attente`;
  else if (dernierEnvoiMs !== null) envois += ` (dernier envoi à ${heure(dernierEnvoiMs)})`;
  return (
    <Boite as="section" aria-labelledby="titre-etat" className="flex flex-col gap-2">
      <h2 id="titre-etat" className="text-lg font-semibold">
        Ce que voit le téléphone
      </h2>
      <dl className="divide-y divide-ligne">
        <Ligne libelle="Position GPS">{texteGps(capteurs)}</Ligne>
        <Ligne libelle="Mouvement">
          {TEXTES_MOUVEMENT[capteurs.mouvement]}
          {capteurs.mouvement === "a_autoriser" && (
            <Bouton variante="secondaire" className="mt-2 sm:ml-3 sm:mt-0" onClick={() => void demanderPermissionMouvement()}>
              Autoriser le capteur de mouvement
            </Bouton>
          )}
        </Ligne>
        <Ligne libelle="Détection de chute">{TEXTES_CHUTE[capteurs.chute]}</Ligne>
        <Ligne libelle="Batterie">{texteBatterie(capteurs.batterie)}</Ligne>
        <Ligne libelle="Écran">{TEXTES_ECRAN[capteurs.ecran]}</Ligne>
        <Ligne libelle="Envois au QG">
          {envois}
          {enAttente > 0 && (
            <Bouton variante="secondaire" className="mt-2 sm:ml-3 sm:mt-0" onClick={() => void viderFile()}>
              Envoyer maintenant
            </Bouton>
          )}
        </Ligne>
      </dl>
    </Boite>
  );
}

/**
 * Page « Ce téléphone » : réglages et gestes de l'explorateur, mobile d'abord. Gestes vitaux en tête, visibles sans
 * défiler (Je vais bien, SOS), puis l'activation, la pause, l'état des capteurs et les contacts d'urgence.
 */
export function ReglagesTelephone() {
  return (
    <div className="flex flex-col gap-6 pb-[env(safe-area-inset-bottom)]">
      <Boite as="section" aria-labelledby="titre-gestes" rembourrage="lg" className="flex flex-col gap-5">
        <h2 id="titre-gestes" className="sr-only">
          Gestes vers le QG
        </h2>
        <JeVaisBien />
        <BoutonSos />
      </Boite>
      <Activation />
      <div className="grid gap-6 md:grid-cols-2">
        <PauseCamp />
        <EtatTelephone />
      </div>
      <Boite as="div">
        <GestionContactsUrgence />
      </Boite>
    </div>
  );
}
