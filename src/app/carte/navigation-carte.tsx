"use client";

import { useState, type ReactNode } from "react";
import { BandeauNavigation } from "@/components/navigation-gps/bandeau-navigation";
import { EcranArrivee } from "@/components/navigation-gps/ecran-arrivee";
import { PiedNavigation } from "@/components/navigation-gps/pied-navigation";
import { useNavigation, type Navigation } from "@/components/navigation-gps/use-navigation";
import { BoutonAjouterEtape } from "@/components/etapes/bouton-ajouter-etape";
import { Alerte } from "@/components/ui/alerte";
import type { Lieu } from "@/lib/data/trajet";
import { vitesseTheorique } from "@/lib/domain/navigation";
import type { PointGps } from "@/lib/domain/trajet";
import { PanneauEtapeEnRoute } from "./bloc-etapes";
import { demanderItineraire } from "./demande";
import { ajouterChoix, type Affichage, type Etape, type EtapePassage } from "./etapes";

/** Réserve du bas de la carte pendant la navigation : la hauteur du pied, pour garder les boutons au-dessus. */
export const RESERVE_PIED_NAVIGATION = "13rem";

export type Recalcul = { enCours: boolean; erreur: string | null };

const AUCUN_POINT: readonly PointGps[] = [];
const AU_REPOS: Recalcul = { enCours: false, erreur: null };

export type NavigationCarte = {
  actif: boolean;
  nav: Navigation;
  recalcul: Recalcul;
  /** Étapes pas encore atteintes, dans l'ordre : celles qu'un recalcul garde. */
  restantes: EtapePassage[];
  /** À appeler sur le geste « Démarrer » : la boussole d'iPhone ne s'autorise que pendant ce geste. */
  demarrer: () => void;
  quitter: () => void;
  /** Nouvel itinéraire depuis la position GPS réelle, par ces étapes (par défaut, les restantes). */
  recalculer: (etapes?: readonly EtapePassage[]) => Promise<void>;
  /** Ajoute une étape en route (au plus petit détour), puis recalcule. */
  ajouter: (choix: Etape) => void;
};

/**
 * Navigation en temps réel sur l'itinéraire affiché : suivi GPS, boussole, écran allumé (useNavigation), recalcul depuis
 * la position (hors itinéraire, ou après l'ajout d'une étape en route). Les étapes déjà passées ne sont jamais renvoyées.
 * En cas d'échec, l'ancienne route reste et le message est affiché : jamais de tracé inventé.
 */
export function useNavigationCarte(affichage: Affichage | null, remplacer: (a: Affichage) => void): NavigationCarte {
  const [actif, setActif] = useState(false);
  const [recalcul, setRecalcul] = useState<Recalcul>(AU_REPOS);
  const nav = useNavigation({
    route: affichage?.points ?? AUCUN_POINT,
    etapes: affichage?.etapes,
    manoeuvres: affichage?.manoeuvres,
    vitesseTheoriqueMs: affichage ? vitesseTheorique(affichage.resume) : null,
    nomArrivee: affichage?.nomArrivee ?? null,
    actif: actif && affichage !== null,
  });
  const etapes = affichage?.etapes ?? [];
  // Sans relevé encore placé sur la route, aucune étape n'est passée ; ensuite, on part de la prochaine (aucune : toutes passées).
  const debut = nav.suivi === null ? 0 : (nav.prochaine?.index ?? etapes.length);
  const restantes = etapes.slice(debut);

  async function recalculer(choisies: readonly EtapePassage[] = restantes) {
    const de = nav.gps.position;
    const a = affichage?.points.at(-1);
    if (!affichage || !de || !a) {
      setRecalcul({ enCours: false, erreur: "Position GPS inconnue : recalcul impossible pour le moment." });
      return;
    }
    setRecalcul({ enCours: true, erreur: null });
    const r = await demanderItineraire(de, a, choisies);
    if (typeof r === "string") {
      setRecalcul({ enCours: false, erreur: r });
      return;
    }
    setRecalcul(AU_REPOS);
    const { itineraire, resume, troncons, manoeuvres } = r;
    // La route part désormais d'un point du trajet : elle n'est plus proposée à l'enregistrement (nomPropose null).
    remplacer({ ...affichage, mode: itineraire.mode, source: itineraire.source, points: itineraire.points, resume, troncons, manoeuvres, etapes: r.etapes, nomPropose: null });
  }

  return {
    actif,
    nav,
    recalcul,
    restantes,
    demarrer() {
      // En premier et sans attendre : Safari n'accorde la boussole que dans le geste de l'utilisateur.
      void nav.cap.demander();
      setRecalcul(AU_REPOS);
      setActif(true);
    },
    quitter() {
      setActif(false);
      setRecalcul(AU_REPOS);
    },
    recalculer,
    ajouter(choix) {
      const position = nav.gps.position;
      const r = ajouterChoix(restantes, choix, position, position, affichage?.points.at(-1) ?? null);
      if (r.ok) void recalculer(r.etapes);
      else setRecalcul({ enCours: false, erreur: r.message });
    },
  };
}

export type ProprietesCoucheNavigation = {
  n: NavigationCarte;
  nomArrivee: string | null;
  /** Choix d'une étape sur la carte en cours : le bandeau laisse la place à sa consigne. */
  choixEnCours: boolean;
  /** Panneau « Ajouter une étape » (recherche, lieux enregistrés) ouvert. */
  ajoutOuvert: boolean;
  surAjoutOuvert: (ouvert: boolean) => void;
  surAjouter: (choix: Etape) => void;
  surChoisirSurCarte: () => void;
  surQuitter: () => void;
  lieux: readonly Lieu[];
};

/**
 * Habillage de la navigation : bandeau du haut (instruction, flèche, recalcul ; masqué pendant l'ajout d'une étape),
 * pied (reste, durée, arrivée, « Ajouter une étape », « Quitter ») ou écran d'arrivée, et panneau d'ajout d'une étape.
 */
export function CoucheNavigation(p: Readonly<ProprietesCoucheNavigation>) {
  const { n } = p;
  const { vue } = n.nav;
  let complement: ReactNode = null;
  if (n.recalcul.enCours) complement = <Alerte niveau="info">Nouvel itinéraire en calcul…</Alerte>;
  else if (n.recalcul.erreur) complement = <Alerte niveau="prudence">{n.recalcul.erreur}</Alerte>;
  const ouvrirAjout = () => p.surAjoutOuvert(true);
  // Pendant un recalcul, pas de nouvel ajout : il partirait des étapes d'avant le recalcul et en perdrait une
  // (le bouton, sans aucun choix, est inactif ; le bandeau dit qu'un itinéraire est en calcul).
  const libre = !n.recalcul.enCours;
  const ajout = (
    <BoutonAjouterEtape
      nombre={n.restantes.length}
      surRechercher={libre ? ouvrirAjout : undefined}
      surChoisirSurCarte={libre ? p.surChoisirSurCarte : undefined}
      surLieuEnregistre={libre && p.lieux.length > 0 ? ouvrirAjout : undefined}
    />
  );
  return (
    <>
      {!p.choixEnCours && !p.ajoutOuvert && (
        <BandeauNavigation vue={vue} surRecalculer={() => void n.recalculer()} recalculEnCours={n.recalcul.enCours} complement={complement} />
      )}
      {vue.statut === "arrive" ? <EcranArrivee nomArrivee={p.nomArrivee} surTerminer={p.surQuitter} /> : <PiedNavigation vue={vue} surQuitter={p.surQuitter} ajout={ajout} />}
      {p.ajoutOuvert && (
        <PanneauEtapeEnRoute
          lieux={p.lieux}
          position={n.nav.gps.position}
          surAjouter={p.surAjouter}
          surChoisirSurCarte={p.surChoisirSurCarte}
          surFermer={() => p.surAjoutOuvert(false)}
        />
      )}
    </>
  );
}
