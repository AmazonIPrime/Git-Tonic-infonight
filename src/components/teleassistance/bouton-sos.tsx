"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { formaterHorodatage } from "@/lib/domain/qg";
import type { PositionEntrante } from "@/lib/domain/qg-contrat";
import { DUREE_APPUI_SOS_MS } from "@/lib/domain/qg-telephone";
import { vibrer } from "@/app/qg/audio";
import { cx } from "@/components/ui/classes";
import { lirePosition, magasinCapteurs } from "./capteurs";
import { composerMessageSos, useContactsUrgence } from "./contacts-urgence";
import { BOUTON_URGENCE, BOUTON_URGENCE_SECONDAIRE, FenetreUrgence, LiensSms } from "./fenetre-urgence";
import { envoyerBattement, envoyerEvenement, magasinFile, useFileEnvoi } from "./file-envoi";
import { nouvelId } from "./identifiant";
import { useMagasin } from "./magasin";

/** Vibration au début de l'appui, puis à la confirmation. */
export const VIBRATION_DEBUT_SOS: readonly number[] = [200];
export const VIBRATION_SOS: readonly number[] = [500, 200, 500];
/** Une position plus vieille que ça part quand même avec le SOS, puis une fraîche suit dans un battement. */
const POSITION_FRAICHE_MS = 2 * 60_000;
const TOUCHES = new Set([" ", "Enter"]);
/** Anneau de progression : circonférence d'un cercle de rayon 20. */
const CIRCONFERENCE = 2 * Math.PI * 20;

type SosEnvoye = { id: string; dateMs: number; position: PositionEntrante | null };

/**
 * Le SOS part sans attendre le GPS : avec la dernière position connue si elle est fraîche ; sinon une position fraîche
 * est demandée et part au QG dans un battement dès qu'elle arrive.
 */
function envoyerSos(): SosEnvoye {
  const dateMs = Date.now();
  const connue = magasinCapteurs.lire().position;
  const id = envoyerEvenement("sos", { position: connue, date: dateMs });
  if (!connue || dateMs - Date.parse(connue.mesureeLe) > POSITION_FRAICHE_MS) {
    void lirePosition().then((position) => {
      if (position) {
        envoyerBattement({ id: nouvelId(), mesureLe: new Date().toISOString(), raison: "position", position, batterie: null, activite: null });
      }
    });
  }
  return { id, dateMs, position: connue };
}

function titreSos(enFile: boolean, echec: boolean): string {
  if (!enFile) return "SOS envoyé au QG";
  return echec ? "SOS en attente de réseau" : "Envoi du SOS…";
}

/** Écran de confirmation du SOS : état de l'envoi, SMS tout prêts, annulation d'une fausse alerte. */
function ConfirmationSos({ sos, annuler, fermer }: Readonly<{ sos: SosEnvoye; annuler: () => void; fermer: () => void }>) {
  const file = useMagasin(magasinFile);
  const { echec } = useFileEnvoi();
  const contacts = useContactsUrgence();
  const enFile = file.some((e) => e.donnee.id === sos.id);
  const position = sos.position ? { latitude: sos.position.lat, longitude: sos.position.lon } : null;
  const heure = formaterHorodatage(new Date(sos.dateMs), { jour: false });
  const envois = file.length > 1 ? `${file.length} envois` : "1 envoi";
  const detail =
    enFile && echec
      ? `Pas de réseau : ${envois} en file, le SOS part dès le retour du réseau. Préviens aussi tes contacts par SMS.`
      : `SOS déclenché à ${heure}. Le QG voit ta dernière position connue.`;
  return (
    <FenetreUrgence id="sos" titre={titreSos(enFile, echec)} description={<p>{detail}</p>}>
      <LiensSms contacts={contacts} message={composerMessageSos(sos.dateMs, position)} intro="Préviens aussi par SMS :" />
      <button type="button" onClick={fermer} className={BOUTON_URGENCE}>
        Fermer (le SOS reste actif)
      </button>
      <button type="button" onClick={annuler} className={BOUTON_URGENCE_SECONDAIRE}>
        Annuler le SOS (fausse alerte)
      </button>
    </FenetreUrgence>
  );
}

/**
 * Bouton SOS : appui maintenu 2 s (doigt, souris, ou Espace / Entrée gardée enfoncée), pour qu'il ne parte pas dans une
 * poche. L'anneau se remplit pendant l'appui (immobile si les animations sont réduites), le téléphone vibre au début
 * puis à la confirmation. Relâché avant 2 s : rien ne part.
 */
export function BoutonSos() {
  const [appui, setAppui] = useState(false);
  const [sos, setSos] = useState<SosEnvoye | null>(null);
  const minuteur = useRef<ReturnType<typeof setTimeout> | null>(null);

  function arreterMinuteur() {
    if (minuteur.current !== null) clearTimeout(minuteur.current);
    minuteur.current = null;
  }

  useEffect(() => arreterMinuteur, []);

  function declencher() {
    minuteur.current = null;
    setAppui(false);
    vibrer([...VIBRATION_SOS]);
    setSos(envoyerSos());
  }

  function commencer() {
    if (minuteur.current !== null || sos) return;
    setAppui(true);
    vibrer([...VIBRATION_DEBUT_SOS]);
    minuteur.current = setTimeout(declencher, DUREE_APPUI_SOS_MS);
  }

  function relacher() {
    if (minuteur.current === null) return;
    arreterMinuteur();
    setAppui(false);
    vibrer(0);
  }

  function surPointeurBas(e: PointerEvent<HTMLButtonElement>) {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    commencer();
  }

  function surToucheBas(e: KeyboardEvent<HTMLButtonElement>) {
    if (!TOUCHES.has(e.key)) return;
    e.preventDefault();
    if (!e.repeat) commencer();
  }

  function surToucheHaut(e: KeyboardEvent<HTMLButtonElement>) {
    if (!TOUCHES.has(e.key)) return;
    e.preventDefault();
    relacher();
  }

  function annuler() {
    if (sos) envoyerEvenement("sos_annule", { cible: sos.id, position: magasinCapteurs.lire().position });
    setSos(null);
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        aria-describedby="aide-sos"
        onPointerDown={surPointeurBas}
        onPointerUp={relacher}
        onPointerCancel={relacher}
        onPointerLeave={relacher}
        onKeyDown={surToucheBas}
        onKeyUp={surToucheHaut}
        onBlur={relacher}
        onContextMenu={(e) => e.preventDefault()}
        className="flex min-h-20 w-full touch-none items-center justify-center gap-4 rounded-2xl border border-danger-fonce bg-danger-aplat px-5 text-2xl font-semibold text-white select-none [-webkit-touch-callout:none]"
      >
        <svg aria-hidden="true" viewBox="0 0 48 48" className="size-12 shrink-0 -rotate-90">
          <circle cx="24" cy="24" r="20" fill="none" stroke="currentColor" strokeOpacity="0.35" strokeWidth="4" />
          <circle
            cx="24"
            cy="24"
            r="20"
            fill="none"
            stroke="currentColor"
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={CIRCONFERENCE}
            strokeDashoffset={appui ? 0 : CIRCONFERENCE}
            className={cx(appui ? "transition-[stroke-dashoffset] duration-[2000ms] ease-linear" : "transition-none", "motion-reduce:transition-none")}
          />
        </svg>
        <span>{appui ? "Maintiens…" : "SOS"}</span>
      </button>
      <p id="aide-sos" className="text-sm text-encre-2">
        Maintiens le bouton appuyé 2 secondes : le QG reçoit le SOS et ta position, même hors réseau dès son retour.
      </p>
      {sos && <ConfirmationSos sos={sos} annuler={annuler} fermer={() => setSos(null)} />}
    </div>
  );
}
