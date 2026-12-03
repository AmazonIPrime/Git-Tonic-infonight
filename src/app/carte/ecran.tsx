"use client";

import Link from "next/link";
import { useState, type CSSProperties } from "react";
import { Carte, type TraceCarte } from "@/components/carte/carte";
import { useSuiviPosition } from "@/components/carte/position";
import { Alerte } from "@/components/ui/alerte";
import { Bouton } from "@/components/ui/bouton";
import { Icone } from "@/components/ui/icones";
import { MenuRapide } from "@/components/ui/menu-rapide";
import type { Lieu } from "@/lib/data/trajet";
import type { PointGps } from "@/lib/domain/trajet";
import { lireReponseItineraire, MA_POSITION, nomPropose, pointDe, resumeCourt, urlItineraire, type Affichage, type Etape, type ResumeItineraire as Resume } from "./etapes";
import { PanneauRecherche } from "./recherche";
import { ResumeItineraire } from "./resume-itineraire";

/** Trajet enregistré ouvert depuis l'accueil (/carte?trajet=<id>), lu en base côté serveur. */
export type TrajetCharge = { id: number; nom: string; points: PointGps[]; resume: Resume };

export type ProprietesEcranCarte = {
  lieux: readonly Lieu[];
  traces: readonly TraceCarte[];
  trajet: TrajetCharge | null;
  /** Un identifiant de trajet était demandé mais n'existe pas (supprimé). */
  trajetInconnu: boolean;
  /** Ouvrir directement la recherche (/carte?chercher=1). */
  chercher: boolean;
  /** Arrivée pré-remplie (/carte?vers=lat,lon). */
  vers: PointGps | null;
};

/** Hauteur de l'en-tête (48 px + marge du haut) : le panneau latéral et les cadrages commencent dessous. */
const SOUS_L_ENTETE = { "--haut-panneau": "calc(max(0.75rem, env(safe-area-inset-top)) + 3.75rem)" } as CSSProperties;
const BOITE = "pointer-events-auto rounded-xl border border-ligne bg-surface/96 text-encre shadow-md backdrop-blur-xl";

function depuisTrajet(t: TrajetCharge): Affichage {
  return { titre: t.nom, mode: "enregistre", source: "Trajet enregistré, altitudes Open-Meteo.", points: t.points, resume: t.resume, nomPropose: null };
}

type Calcul = { enCours: boolean; erreur: string | null };

/** Demande l'itinéraire au serveur et le traduit en affichage ; un message clair sinon, jamais de tracé inventé. */
async function demanderItineraire(de: PointGps, a: PointGps, depart: Etape, arrivee: Etape): Promise<Affichage | string> {
  try {
    const reponse = await fetch(urlItineraire(de, a));
    const lu = reponse.ok ? lireReponseItineraire(await reponse.json()) : null;
    if (!lu) return reponse.status === 400 ? "Départ ou arrivée invalide." : "Itinéraire indisponible pour le moment. Réessaie dans un instant.";
    return { titre: `Vers ${arrivee.nom}`, mode: lu.itineraire.mode, source: lu.itineraire.source, points: lu.itineraire.points, resume: lu.resume, nomPropose: nomPropose(depart, arrivee) };
  } catch {
    return "Pas de réseau : itinéraire impossible à calculer.";
  }
}

/**
 * Écran carte plein écran : GPS suivi dès l'ouverture, recherche d'itinéraire en haut (le clavier ne la cache pas),
 * feuille du bas fermée en une ligne, contrôles mobiles au-dessus d'elle. Toutes les données sont réelles : GPS du
 * téléphone, serveur (adresses, itinéraire, météo) et trajets enregistrés.
 */
export function EcranCarte(p: Readonly<ProprietesEcranCarte>) {
  const gps = useSuiviPosition(true);
  const [suivre, setSuivre] = useState(true);
  const [recherche, setRecherche] = useState(p.chercher || p.vers !== null);
  const [depart, setDepart] = useState<Etape>(MA_POSITION);
  const [arrivee, setArrivee] = useState<Etape | null>(p.vers ? { nom: "Point indiqué", point: p.vers, genre: "carte" } : null);
  const [choix, setChoix] = useState<"depart" | "arrivee" | null>(null);
  const [calcul, setCalcul] = useState<Calcul>({ enCours: false, erreur: null });
  const [affichage, setAffichage] = useState<Affichage | null>(p.trajet ? depuisTrajet(p.trajet) : null);
  const [version, setVersion] = useState(0);

  async function calculer() {
    const de = pointDe(depart, gps.position);
    const a = arrivee ? pointDe(arrivee, gps.position) : null;
    if (!de || !a || !arrivee) return;
    setCalcul({ enCours: true, erreur: null });
    const resultat = await demanderItineraire(de, a, depart, arrivee);
    if (typeof resultat === "string") {
      setCalcul({ enCours: false, erreur: resultat });
      return;
    }
    setCalcul({ enCours: false, erreur: null });
    setAffichage(resultat);
    setVersion((v) => v + 1);
    setRecherche(false);
    // L'itinéraire est cadré : le suivi reprendra au bouton de position.
    setSuivre(false);
  }

  function effacer() {
    setAffichage(null);
    setArrivee(null);
    setDepart(MA_POSITION);
  }

  function pointChoisi(point: PointGps) {
    const etape: Etape = { nom: `Point choisi (${point.lat.toFixed(4)}, ${point.lon.toFixed(4)})`, point, genre: "carte" };
    if (choix === "depart") setDepart(etape);
    else setArrivee(etape);
    setChoix(null);
    setRecherche(true);
  }

  const points = affichage?.points;
  const pastilleA = points ? points[0] : depart.point;
  const pastilleB = points ? points.at(-1) : arrivee?.point;
  const charge = p.trajet;
  // Le trajet ouvert est déjà tracé à l'accent : on ne le redouble pas en gris.
  const traces = charge ? p.traces.filter((t) => t.id !== charge.id) : p.traces;

  return (
    <div style={SOUS_L_ENTETE} className="fixed inset-0 z-0">
      <Carte
        classeConteneur="relative h-full w-full"
        meteo
        controles="mobiles"
        position={gps.position}
        precisionM={gps.precisionM}
        suivre={suivre}
        surSuivi={setSuivre}
        surLocaliser={gps.erreur ? gps.relancer : undefined}
        localisationEnCours={gps.enCours}
        lieux={p.lieux}
        traces={traces}
        itineraire={points}
        depart={pastilleA ?? null}
        arrivee={pastilleB ?? null}
        cadrer={points ?? null}
        surClic={choix ? pointChoisi : undefined}
        titrePanneau={affichage ? "Itinéraire" : "Autour de moi"}
        resumePanneau={affichage ? resumeCourt(affichage) : undefined}
        ouvrirPanneau={version > 0 ? version : null}
        panneau={
          <>
            {gps.erreur && <Alerte niveau="prudence">{gps.erreur}</Alerte>}
            {p.trajetInconnu && <Alerte niveau="prudence">Trajet introuvable : il a peut-être été supprimé.</Alerte>}
            {affichage && <ResumeItineraire key={version} affichage={affichage} surEffacer={effacer} />}
          </>
        }
      />

      <header
        data-obstacle-carte=""
        className="pointer-events-none fixed inset-x-0 top-0 z-40 flex items-center gap-2 pt-[max(0.75rem,env(safe-area-inset-top))] pr-[max(0.75rem,env(safe-area-inset-right))] pl-[max(0.75rem,env(safe-area-inset-left))]"
      >
        <Link href="/" aria-label="Retour à l'accueil" className={`${BOITE} grid size-12 shrink-0 place-items-center no-underline`}>
          <Icone nom="retour" taille={22} />
        </Link>
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={recherche}
          onClick={() => setRecherche(true)}
          className={`${BOITE} flex h-12 min-w-0 flex-1 items-center gap-2.5 px-4 text-left text-base font-medium md:max-w-md`}
        >
          <Icone nom="recherche" className="text-encre-3" />
          <span className="truncate">{arrivee ? arrivee.nom : "Où aller ?"}</span>
        </button>
        <div className="pointer-events-auto ml-auto shrink-0">
          <MenuRapide iconeSeule />
        </div>
      </header>

      {choix && (
        <div
          role="status"
          data-obstacle-carte=""
          className={`${BOITE} fixed top-[calc(max(0.75rem,env(safe-area-inset-top))+3.75rem)] right-[max(0.75rem,env(safe-area-inset-right))] left-[max(0.75rem,env(safe-area-inset-left))] z-40 flex items-center gap-2 py-1 pr-1 pl-4 md:right-auto md:w-[26rem]`}
        >
          <span className="flex-1 font-medium">Touche la carte pour placer {choix === "depart" ? "le départ" : "l'arrivée"}.</span>
          <Bouton
            variante="discret"
            onClick={() => {
              setChoix(null);
              setRecherche(true);
            }}
          >
            Annuler
          </Bouton>
        </div>
      )}

      {recherche && (
        <PanneauRecherche
          depart={depart}
          arrivee={arrivee}
          surDepart={setDepart}
          surArrivee={setArrivee}
          lieux={p.lieux}
          position={gps.position}
          erreurGps={gps.erreur}
          surChoisirSurCarte={(champ) => {
            setChoix(champ);
            setRecherche(false);
          }}
          surCalculer={calculer}
          calculEnCours={calcul.enCours}
          erreur={calcul.erreur}
          surFermer={() => setRecherche(false)}
        />
      )}
    </div>
  );
}
