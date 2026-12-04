"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { BandeauNavigation } from "@/components/navigation-gps/bandeau-navigation";
import { CommandesImmersives } from "@/components/navigation-gps/commandes-immersives";
import { EcranArrivee } from "@/components/navigation-gps/ecran-arrivee";
import { PiedNavigation } from "@/components/navigation-gps/pied-navigation";
import { useNavigation, type Navigation } from "@/components/navigation-gps/use-navigation";
import { BoutonAjouterEtape } from "@/components/etapes/bouton-ajouter-etape";
import { BandeauNotification } from "@/components/notifications-trajet/bandeau-notification";
import { useNotificationsTrajet } from "@/components/notifications-trajet/use-notifications-trajet";
import { Alerte } from "@/components/ui/alerte";
import type { Lieu } from "@/lib/data/trajet";
import { vitesseTheorique } from "@/lib/domain/navigation";
import type { PointGps } from "@/lib/domain/trajet";
import { PanneauEtapeEnRoute } from "./bloc-etapes";
import { demanderItineraire } from "./demande";
import { premiereRestante, prendreEnCompte, suivreEtapes } from "./etapes-atteintes";
import { ajouterChoix, type Affichage, type Etape, type EtapePassage } from "./etapes";

/** Réserve du bas de la carte pendant la navigation : la hauteur du pied, pour garder les boutons au-dessus. */
export const RESERVE_PIED_NAVIGATION = "13rem";

export type Recalcul = { enCours: boolean; erreur: string | null };

const AUCUN_POINT: readonly PointGps[] = [];
const AUCUNE_ETAPE: readonly EtapePassage[] = [];
const AU_REPOS: Recalcul = { enCours: false, erreur: null };

export type NavigationCarte = {
  actif: boolean;
  nav: Navigation;
  recalcul: Recalcul;
  /** Étapes pas encore atteintes, dans l'ordre : celles qu'un recalcul garde et que la carte montre en route. */
  restantes: EtapePassage[];
  /** Mode immersif : la carte est tenue nord en haut (boussole touchée) au lieu de tourner avec le cap. */
  nord: boolean;
  basculerNord: () => void;
  /** Orientation que la carte a réellement (0 nord en haut, sinon le dernier cap connu) : la rose de la boussole la montre. */
  capCarte: number | null;
  /** À appeler sur le geste « Démarrer » : la boussole d'iPhone ne s'autorise que pendant ce geste. */
  demarrer: () => void;
  quitter: () => void;
  /** Oublie le recalcul en cours : sa réponse, si elle arrive, est ignorée (itinéraire effacé ou remplacé). */
  annuler: () => void;
  /** Nouvel itinéraire depuis la position GPS réelle, par ces étapes (par défaut, les restantes). */
  recalculer: (etapes?: readonly EtapePassage[]) => Promise<void>;
  /** Ajoute une étape en route (au plus petit détour), puis recalcule. */
  ajouter: (choix: Etape) => void;
};

/**
 * Navigation en temps réel sur l'itinéraire affiché : suivi GPS, boussole, écran allumé (useNavigation), recalcul depuis
 * la position (hors itinéraire, ou après l'ajout d'une étape en route). Les étapes déjà passées ne sont jamais renvoyées,
 * et une étape n'est passée qu'approchée par le GPS puis dépassée sur la route (etapes-atteintes.ts) : hors itinéraire,
 * rien n'avance. En cas d'échec, l'ancienne route reste et le message est affiché : jamais de tracé inventé. Une réponse
 * qui arrive après « Quitter », un autre recalcul ou l'effacement de l'itinéraire est ignorée.
 */
export function useNavigationCarte(affichage: Affichage | null, remplacer: (a: Affichage) => void): NavigationCarte {
  const [actif, setActif] = useState(false);
  const [recalcul, setRecalcul] = useState<Recalcul>(AU_REPOS);
  const [nord, setNord] = useState(false);
  const [dernierCap, setDernierCap] = useState<number | null>(null);
  // Numéro de la dernière demande : une réponse d'un autre numéro est périmée.
  const demande = useRef(0);
  const route = affichage?.points ?? AUCUN_POINT;
  const etapes = affichage?.etapes ?? AUCUNE_ETAPE;
  const nav = useNavigation({
    route,
    etapes,
    manoeuvres: affichage?.manoeuvres,
    vitesseTheoriqueMs: affichage ? vitesseTheorique(affichage.resume) : null,
    nomArrivee: affichage?.nomArrivee ?? null,
    actif: actif && affichage !== null,
  });

  // État ajusté pendant le rendu, à chaque nouvel état de suivi ; un autre tracé (recalcul, autre calcul) repart de zéro.
  const [atteintes, setAtteintes] = useState(() => suivreEtapes(route, etapes));
  let suivies = atteintes.route === route && atteintes.etapes === etapes ? atteintes : suivreEtapes(route, etapes, nav.suivi);
  const position = nav.gps.position;
  if (nav.suivi !== null && position !== null) {
    suivies = prendreEnCompte(suivies, {
      suivi: nav.suivi,
      surRoute: nav.vue.statut !== "hors-itineraire",
      prochaine: nav.prochaine?.index ?? null,
      position,
      precisionM: nav.gps.precisionM,
    });
  }
  if (suivies !== atteintes) setAtteintes(suivies);
  const debut = premiereRestante(suivies);
  const restantes = useMemo(() => etapes.slice(debut), [etapes, debut]);

  function annuler() {
    demande.current += 1;
    setRecalcul(AU_REPOS);
  }

  async function recalculer(choisies: readonly EtapePassage[] = restantes) {
    const de = nav.gps.position;
    const a = affichage?.points.at(-1);
    if (!affichage || !de || !a) {
      setRecalcul({ enCours: false, erreur: "Position GPS inconnue : recalcul impossible pour le moment." });
      return;
    }
    demande.current += 1;
    const numero = demande.current;
    setRecalcul({ enCours: true, erreur: null });
    const r = await demanderItineraire(de, a, choisies);
    if (numero !== demande.current) return;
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
    nord,
    capCarte: nord ? 0 : dernierCap,
    basculerNord() {
      // Carte nord en haut, la caméra garde cette orientation même sans cap : la rose repart de 0.
      if (!nord) setDernierCap(0);
      setNord(!nord);
    },
    demarrer() {
      // En premier et sans attendre : Safari n'accorde la boussole que dans le geste de l'utilisateur.
      void nav.cap.demander();
      annuler();
      setNord(false);
      setDernierCap(null);
      setActif(true);
    },
    quitter() {
      setActif(false);
      setNord(false);
      setDernierCap(null);
      annuler();
    },
    annuler,
    recalculer,
    ajouter(choix) {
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
  /** La carte suit l'explorateur ; faux après un glissé de l'utilisateur (« Recentrer » apparaît). */
  suivre: boolean;
  surRecentrer: () => void;
};

/**
 * Habillage de la navigation (mode immersif) : bandeau du haut (instruction, flèche, recalcul ; masqué pendant l'ajout
 * d'une étape) avec les notifications de trajet au-dessus et, dessous, la boussole et « Recentrer »; pied (reste, durée, arrivée, « Ajouter une étape », « Quitter ») ou écran d'arrivée, et panneau d'ajout d'une étape.
 */
export function CoucheNavigation(p: Readonly<ProprietesCoucheNavigation>) {
  const { n } = p;
  const { vue } = n.nav;
  const notifications = useNotificationsTrajet({ nav: n.nav, recalcul: n.recalcul, restantes: n.restantes, actif: true });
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
        <BandeauNavigation
          vue={vue}
          surRecalculer={() => void n.recalculer()}
          recalculEnCours={n.recalcul.enCours}
          complement={complement}
          alerte={notifications.courante && <BandeauNotification key={notifications.courante.id} notification={notifications.courante} surFermer={() => notifications.fermer(notifications.courante?.id ?? 0)} />}
          commandes={
            <CommandesImmersives
              capCarte={n.capCarte}
              nordEnHaut={n.nord}
              surBasculerNord={() => {
                n.basculerNord();
                p.surRecentrer();
              }}
              suivre={p.suivre}
              surRecentrer={p.surRecentrer}
            />
          }
        />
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
