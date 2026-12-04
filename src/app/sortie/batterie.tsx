"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { MARGE_BATTERIE, evaluerBatterie, lireDuree, lirePourcentage, type MesureBatterie } from "@/lib/domain/sortie-batterie";
import { DUREE_MAX_HEURES } from "@/lib/domain/sortie";

/** Battery Status API : absente des types DOM de TypeScript (Chrome et Android seulement). */
type GestionnaireBatterie = EventTarget & { level: number; charging: boolean; dischargingTime: number };
type NavigateurAvecBatterie = Navigator & { getBattery?: () => Promise<GestionnaireBatterie> };

const EVENEMENTS = ["levelchange", "chargingchange", "dischargingtimechange"] as const;
const CHAMP = "block w-full rounded border p-3 bg-background";
const LIBELLES = { suffisant: "SUFFISANTE", juste: "JUSTE", insuffisant: "INSUFFISANTE" } as const;

function sansAbonnement() {
  return () => {};
}
function apiPresente() {
  return typeof (navigator as NavigateurAvecBatterie).getBattery === "function";
}
/** Côté serveur, on ne sait pas encore : null. */
function apiInconnue() {
  return null;
}

/** Lit la batterie du téléphone et suit ses changements ; échec = API refusée par le navigateur. */
function useBatterie(presente: boolean | null) {
  const [mesure, setMesure] = useState<MesureBatterie | null>(null);
  const [echec, setEchec] = useState(false);
  useEffect(() => {
    if (!presente) return;
    let actif = true;
    let batterie: GestionnaireBatterie | null = null;
    const lire = () => {
      if (actif && batterie) {
        setMesure({ niveau: batterie.level, enCharge: batterie.charging, dischargingTime: batterie.dischargingTime });
      }
    };
    (navigator as NavigateurAvecBatterie).getBattery?.().then(
      (b) => {
        // Démonté avant la réponse : le nettoyage est déjà passé, on n'ajoute aucun écouteur.
        if (!actif) return;
        batterie = b;
        lire();
        for (const e of EVENEMENTS) b.addEventListener(e, lire);
      },
      () => setEchec(true),
    );
    return () => {
      actif = false;
      for (const e of EVENEMENTS) batterie?.removeEventListener(e, lire);
    };
  }, [presente]);
  return { mesure, echec };
}

function heuresLisibles(h: number): string {
  return `${Math.round(h * 10) / 10} h`.replace(".", ",");
}

function Verdict({ mesure, heures }: Readonly<{ mesure: MesureBatterie | null; heures: number | null }>) {
  const evaluation = mesure === null || heures === null ? null : evaluerBatterie(mesure, heures);
  if (evaluation === null) return <p>Indique la charge et la durée pour savoir si le téléphone tiendra.</p>;
  const origine =
    evaluation.source === "telephone" ? "d'après le téléphone" : "estimation pour GPS actif et écran allumé par moments";
  return (
    <div role="status">
      <p className="text-xl font-bold">Batterie {LIBELLES[evaluation.verdict]}</p>
      <p>
        Autonomie estimée : {heuresLisibles(evaluation.autonomieHeures)} ({origine}). Il faut{" "}
        {heuresLisibles(evaluation.heuresAvecMarge)} : durée × {String(MARGE_BATTERIE).replace(".", ",")} de marge.
      </p>
      <p className="font-bold">{evaluation.conseil}</p>
    </div>
  );
}

function Niveau({ presente, mesure, echec, onSaisie }: Readonly<{
  presente: boolean | null;
  mesure: MesureBatterie | null;
  echec: boolean;
  onSaisie: (valeur: string) => void;
}>) {
  // Tant que l'API n'est pas écartée (rendu serveur, lecture en cours), on attend la mesure.
  if (presente !== false && !echec) {
    if (mesure === null) return <p>Lecture de la batterie du téléphone…</p>;
    return (
      <p>
        Charge mesurée : <strong>{Math.round(mesure.niveau * 100)} %</strong>
        {mesure.enCharge ? " (en charge)" : ""}.
      </p>
    );
  }
  return (
    <>
      <p role="note">Mesure automatique indisponible sur ce navigateur : saisis la charge affichée par le téléphone.</p>
      <label>
        Charge du téléphone (%)
        <input className={CHAMP} type="number" inputMode="numeric" min="0" max="100" onChange={(e) => onSaisie(e.target.value)} />
      </label>
    </>
  );
}

function Duree({ heuresPrevues, onSaisie }: Readonly<{ heuresPrevues: number | null; onSaisie: (valeur: string) => void }>) {
  if (heuresPrevues !== null) return <p>Durée de sortie prévue : {heuresLisibles(heuresPrevues)}.</p>;
  return (
    <label>
      Durée de la sortie (heures)
      <input className={CHAMP} type="number" inputMode="decimal" min="0.5" max={DUREE_MAX_HEURES} step="0.5" onChange={(e) => onSaisie(e.target.value)} />
    </label>
  );
}

/** Saisie manuelle : on ne sait pas si le téléphone est en charge, on suppose que non (cas prudent). */
function mesureSaisie(pourcentage: string): MesureBatterie | null {
  const niveau = lirePourcentage(pourcentage);
  return niveau === null ? null : { niveau, enCharge: false };
}

/** Bloc « Téléphone : batterie » : mesure automatique si possible, sinon saisie ; rien n'est enregistré. */
export function BatterieTelephone({ heuresPrevues }: Readonly<{ heuresPrevues: number | null }>) {
  const presente = useSyncExternalStore(sansAbonnement, apiPresente, apiInconnue);
  const { mesure, echec } = useBatterie(presente);
  const [pourcentage, setPourcentage] = useState("");
  const [duree, setDuree] = useState("");
  const automatique = presente === true && !echec;
  const mesureRetenue = automatique ? mesure : mesureSaisie(pourcentage);
  const heures = heuresPrevues ?? lireDuree(duree);
  return (
    <section aria-labelledby="titre-batterie" className="mt-8 flex max-w-md flex-col gap-3 rounded border-4 border-dashed p-4">
      <h2 id="titre-batterie" className="text-xl font-bold">
        Téléphone : batterie
      </h2>
      <Niveau presente={presente} mesure={mesure} echec={echec} onSaisie={setPourcentage} />
      <Duree heuresPrevues={heuresPrevues} onSaisie={setDuree} />
      <Verdict mesure={mesureRetenue} heures={heures} />
    </section>
  );
}
