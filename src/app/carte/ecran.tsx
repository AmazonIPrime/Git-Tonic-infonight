"use client";

import { useRef, useState, type CSSProperties } from "react";
import { Carte, type TraceCarte } from "@/components/carte/carte";
import { useSuiviPosition } from "@/components/carte/position";
import { AnnonceNavigation } from "@/components/navigation-gps/annonce-navigation";
import { Alerte } from "@/components/ui/alerte";
import { Bouton } from "@/components/ui/bouton";
import { Icone } from "@/components/ui/icones";
import type { Lieu } from "@/lib/data/trajet";
import type { PointGps } from "@/lib/domain/trajet";
import { BlocEtapes } from "./bloc-etapes";
import { demanderItineraire } from "./demande";
import { ajouterChoix, MA_POSITION, nomPropose, pointDe, resumeCourt, type Affichage, type Etape, type EtapePassage, type ResumeItineraire as Resume } from "./etapes";
import { CoucheNavigation, RESERVE_PIED_NAVIGATION, useNavigationCarte, type NavigationCarte } from "./navigation-carte";
import { PanneauRecherche } from "./recherche";
import { ResumeItineraire } from "./resume-itineraire";

/** Trajet enregistré ouvert depuis l'accueil (/carte?trajet=<id>), lu en base côté serveur, avec ses étapes. */
export type TrajetCharge = { id: number; nom: string; points: PointGps[]; resume: Resume; etapes: EtapePassage[] };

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

/**
 * La carte occupe l'écran sous la barre de l'appli (nom « explorateur » et menu, comme partout). Rangée de recherche
 * (48 px + marges) en haut de la carte : le panneau latéral (grand écran) commence dessous.
 */
const SOUS_L_ENTETE = { "--haut-panneau": "4.5rem" } as CSSProperties;
const BOITE = "pointer-events-auto rounded-xl border border-ligne bg-surface/96 text-encre shadow-md backdrop-blur-xl";

/** Ce qu'on touche sur la carte : le départ, l'arrivée ou une étape. */
type Choix = "depart" | "arrivee" | "etape";
const CONSIGNES_CHOIX: Record<Choix, string> = { depart: "le départ", arrivee: "l'arrivée", etape: "l'étape" };

function depuisTrajet(t: TrajetCharge): Affichage {
  return {
    titre: t.nom,
    mode: "enregistre",
    source: "Trajet enregistré, altitudes Open-Meteo.",
    points: t.points,
    resume: t.resume,
    nomPropose: null,
    etapes: t.etapes,
    troncons: [],
    manoeuvres: [],
    nomArrivee: t.nom,
  };
}

type Calcul = { enCours: boolean; erreur: string | null };

/**
 * Ouverture de la feuille : à chaque calcul (version), et tout de suite pour un trajet ouvert depuis l'accueil (son
 * résumé et « Démarrer la navigation » sont visibles sans geste de plus).
 */
function declencheurPanneau(trajetOuvert: boolean, version: number): number | null {
  if (version > 0) return version;
  return trajetOuvert ? 0 : null;
}

/** Bandeau du choix sur la carte : « Touche la carte pour placer l'étape. », avec « Annuler ». */
function BandeauChoix({ choix, surAnnuler }: Readonly<{ choix: Choix; surAnnuler: () => void }>) {
  return (
    <div
      role="status"
      data-obstacle-carte=""
      className={`${BOITE} fixed top-[calc(var(--hauteur-barre)+4.5rem)] right-[max(0.75rem,env(safe-area-inset-right))] left-[max(0.75rem,env(safe-area-inset-left))] z-40 flex items-center gap-2 py-1 pr-1 pl-4 md:right-auto md:w-[26rem]`}
    >
      <span className="flex-1 font-medium">Touche la carte pour placer {CONSIGNES_CHOIX[choix]}.</span>
      <Bouton variante="discret" onClick={surAnnuler}>
        Annuler
      </Bouton>
    </div>
  );
}

type SourcesEtapes = {
  navigation: boolean;
  recherche: boolean;
  affichage: Affichage | null;
  preparees: readonly EtapePassage[];
  restantes: readonly EtapePassage[];
};

/**
 * Étapes posées sur la carte. En route, les seules restantes : numérotées comme le compteur du pied, les passées
 * disparaissent (après un recalcul, la liste du tracé est déjà celle-là). Pendant la préparation, celles de la
 * recherche ; sinon, celles du tracé affiché.
 */
function etapesAMontrer(e: SourcesEtapes): readonly EtapePassage[] {
  if (e.navigation) return e.restantes;
  if (e.recherche || !e.affichage) return e.preparees;
  return e.affichage.etapes;
}

/** Caméra de navigation : le cap (0 si la boussole a mis le nord en haut) et, hors itinéraire, le point où rejoindre la ligne (cadré avec la position). */
function cameraNavigation(n: NavigationCarte) {
  const retour = n.nav.vue.statut === "hors-itineraire" ? (n.nav.suivi?.pointProjete ?? null) : null;
  return { cap: n.nord ? 0 : n.nav.cap.cap, retour };
}

/** Étapes de l'écran : celles qu'on prépare dans la recherche (avant le calcul) et le refus du dernier ajout. */
function useEtapesPreparees() {
  const [etapes, setEtapes] = useState<EtapePassage[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);
  return {
    etapes,
    erreur,
    changer(liste: EtapePassage[]) {
      setEtapes(liste);
      setErreur(null);
    },
    ajouter(choix: Etape, position: PointGps | null, depart: PointGps | null, arrivee: PointGps | null) {
      const r = ajouterChoix(etapes, choix, position, depart, arrivee);
      setErreur(r.ok ? null : r.message);
      if (r.ok) setEtapes(r.etapes);
    },
  };
}

/**
 * Écran carte plein écran : GPS suivi dès l'ouverture, recherche d'itinéraire en haut (départ, étapes, arrivée ; le
 * clavier ne la cache pas), feuille du bas fermée en une ligne, contrôles mobiles au-dessus d'elle. « Démarrer la
 * navigation » passe en guidage temps réel : bandeau en haut, pied en bas, carte qui suit et tourne avec l'explorateur,
 * étapes ajoutables en route. Toutes les données sont réelles : GPS et boussole du téléphone, serveur (adresses,
 * itinéraire, météo) et trajets enregistrés.
 */
export function EcranCarte(p: Readonly<ProprietesEcranCarte>) {
  const gps = useSuiviPosition(true);
  const [suivre, setSuivre] = useState(true);
  const [recherche, setRecherche] = useState(p.chercher || p.vers !== null);
  const [depart, setDepart] = useState<Etape>(MA_POSITION);
  const [arrivee, setArrivee] = useState<Etape | null>(p.vers ? { nom: "Point indiqué", point: p.vers, genre: "carte" } : null);
  const [choix, setChoix] = useState<Choix | null>(null);
  const [calcul, setCalcul] = useState<Calcul>({ enCours: false, erreur: null });
  const [affichage, setAffichage] = useState<Affichage | null>(p.trajet ? depuisTrajet(p.trajet) : null);
  // Cadrage : seulement à l'ouverture d'un trajet ou au calcul (un recalcul en route ne recadre pas).
  const [cadre, setCadre] = useState<PointGps[] | null>(p.trajet ? p.trajet.points : null);
  const [version, setVersion] = useState(0);
  const [ajoutEnRoute, setAjoutEnRoute] = useState(false);
  const preparees = useEtapesPreparees();
  const n = useNavigationCarte(affichage, setAffichage);
  const navigation = n.actif;
  // Numéro du dernier calcul : une réponse arrivée après un autre calcul, l'effacement ou le démarrage est ignorée.
  const demande = useRef(0);

  function oublierCalcul() {
    demande.current += 1;
    setCalcul({ enCours: false, erreur: null });
  }

  async function calculer() {
    const de = pointDe(depart, gps.position);
    const a = arrivee ? pointDe(arrivee, gps.position) : null;
    if (!de || !a || !arrivee) return;
    demande.current += 1;
    const numero = demande.current;
    setCalcul({ enCours: true, erreur: null });
    const r = await demanderItineraire(de, a, preparees.etapes);
    if (numero !== demande.current) return;
    if (typeof r === "string") {
      setCalcul({ enCours: false, erreur: r });
      return;
    }
    setCalcul({ enCours: false, erreur: null });
    const { itineraire, resume, troncons, manoeuvres, etapes } = r;
    setAffichage({
      titre: `Vers ${arrivee.nom}`,
      mode: itineraire.mode,
      source: itineraire.source,
      points: itineraire.points,
      resume,
      nomPropose: nomPropose(depart, arrivee, new Date()),
      etapes,
      troncons,
      manoeuvres,
      nomArrivee: arrivee.nom,
    });
    setCadre(itineraire.points);
    setVersion((v) => v + 1);
    setRecherche(false);
    // L'itinéraire est cadré : le suivi reprendra au bouton de position (ou au démarrage de la navigation).
    setSuivre(false);
  }

  function effacer() {
    oublierCalcul();
    n.annuler();
    setAffichage(null);
    setCadre(null);
    setArrivee(null);
    setDepart(MA_POSITION);
    preparees.changer([]);
  }

  function demarrer() {
    // La navigation demande la boussole en premier, pendant le geste (iPhone).
    n.demarrer();
    oublierCalcul();
    setRecherche(false);
    setChoix(null);
    setSuivre(true);
  }

  function quitter() {
    n.quitter();
    setAjoutEnRoute(false);
    setChoix(null);
    setSuivre(true);
  }

  function ajouterEtape(e: Etape) {
    setAjoutEnRoute(false);
    if (navigation) {
      n.ajouter(e);
      return;
    }
    preparees.ajouter(e, gps.position, pointDe(depart, gps.position), arrivee ? pointDe(arrivee, gps.position) : null);
    setRecherche(true);
  }

  function pointChoisi(point: PointGps) {
    const etape: Etape = { nom: `Point choisi (${point.lat.toFixed(4)}, ${point.lon.toFixed(4)})`, point, genre: "carte" };
    setChoix(null);
    if (choix === "etape") {
      ajouterEtape(etape);
      return;
    }
    if (choix === "depart") setDepart(etape);
    else setArrivee(etape);
    setRecherche(true);
  }

  function annulerChoix() {
    setChoix(null);
    if (!navigation) setRecherche(true);
  }

  const choisirEtapeSurCarte = () => {
    setAjoutEnRoute(false);
    setRecherche(false);
    setChoix("etape");
  };

  const points = affichage?.points;
  const pastilleA = points ? points[0] : depart.point;
  const pastilleB = points ? points.at(-1) : arrivee?.point;
  const etapesCarte = etapesAMontrer({ navigation, recherche, affichage, preparees: preparees.etapes, restantes: n.restantes });
  const charge = p.trajet;
  // Le trajet ouvert est déjà tracé à l'accent : on ne le redouble pas en gris.
  const traces = charge ? p.traces.filter((t) => t.id !== charge.id) : p.traces;
  // En navigation, le point et le guidage lisent le même relevé (celui du suivi de navigation).
  const suivi = navigation ? n.nav.gps : gps;

  return (
    <div style={SOUS_L_ENTETE} className="fixed inset-x-0 top-(--hauteur-barre) bottom-0 z-0">
      <Carte
        classeConteneur="relative h-full w-full"
        meteo
        controles="mobiles"
        position={suivi.position}
        precisionM={suivi.precisionM}
        suivre={suivre}
        surSuivi={setSuivre}
        surLocaliser={gps.erreur ? gps.relancer : undefined}
        localisationEnCours={gps.enCours}
        lieux={p.lieux}
        traces={traces}
        itineraire={points}
        // En route, le départ est derrière soi et sa pastille cacherait le point GPS : elle disparaît.
        depart={navigation ? null : (pastilleA ?? null)}
        arrivee={pastilleB ?? null}
        etapes={etapesCarte}
        cadrer={cadre}
        navigation={navigation ? cameraNavigation(n) : null}
        masquerPanneau={navigation}
        decalageBas={navigation ? RESERVE_PIED_NAVIGATION : undefined}
        surClic={choix ? pointChoisi : undefined}
        titrePanneau={affichage ? "Itinéraire" : "Autour de moi"}
        resumePanneau={affichage ? resumeCourt(affichage) : undefined}
        ouvrirPanneau={declencheurPanneau(charge !== null, version)}
        panneau={
          <>
            {gps.erreur && <Alerte niveau="prudence">{gps.erreur}</Alerte>}
            {p.trajetInconnu && <Alerte niveau="prudence">Trajet introuvable : il a peut-être été supprimé.</Alerte>}
            {affichage && <ResumeItineraire key={version} affichage={affichage} surEffacer={effacer} surDemarrer={demarrer} />}
          </>
        }
      />

      {!navigation && (
        <header
          data-obstacle-carte=""
          className="pointer-events-none fixed inset-x-0 top-[calc(var(--hauteur-barre)+0.75rem)] z-40 flex items-center pr-[max(0.75rem,env(safe-area-inset-right))] pl-[max(0.75rem,env(safe-area-inset-left))]"
        >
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
        </header>
      )}

      {choix && <BandeauChoix choix={choix} surAnnuler={annulerChoix} />}

      {navigation && affichage && (
        <CoucheNavigation
          n={n}
          nomArrivee={affichage.nomArrivee}
          choixEnCours={choix !== null}
          ajoutOuvert={ajoutEnRoute}
          surAjoutOuvert={setAjoutEnRoute}
          surAjouter={ajouterEtape}
          surChoisirSurCarte={choisirEtapeSurCarte}
          surQuitter={quitter}
          lieux={p.lieux}
          suivre={suivre}
          surRecentrer={() => setSuivre(true)}
        />
      )}
      {/* Toujours montée : une zone aria-live doit exister avant que son texte change. */}
      <AnnonceNavigation texte={n.nav.vue.annonce} numero={n.nav.vue.numeroAnnonce} />

      {recherche && !navigation && (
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
          entre={
            <BlocEtapes
              etapes={preparees.etapes}
              surEtapes={preparees.changer}
              surAjouter={ajouterEtape}
              erreur={preparees.erreur}
              lieux={p.lieux}
              position={gps.position}
              surChoisirSurCarte={choisirEtapeSurCarte}
            />
          }
        />
      )}
    </div>
  );
}
