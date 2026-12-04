/**
 * Titres lisibles des trajets : nom court d'un lieu, titre « A → B » tiré d'un nom brut, nom proposé à l'enregistrement.
 * Module pur, partagé par l'accueil (affichage) et la carte (nom proposé).
 */
import { MAX_LONGUEUR_NOM } from "@/lib/domain/trajet";

export const FLECHE = " → ";
/** Au-delà de cette longueur, un nom « De … à … » ne tient plus sur une ligne de titre de téléphone. */
export const TITRE_LONG = 28;

/** Mot de numéro de rue : « 12 », « 4b », « bis », « ter » (un nom en enchaîne parfois plusieurs : « 32 34 Rue X »). */
const NUMERO = /^(?:\d+[a-z]?|bis|ter)$/i;
/** Coordonnées entre parenthèses en fin de nom : « Point choisi (-24.7270, 15.3410) ». */
const COORDS = /\([^()]*\)$/;

const commenceParChiffre = (texte: string) => /^\d/.test(texte);

/** Premier élément significatif d'un nom : avant la première virgule, sans numéro de rue ni coordonnées. */
export function nomCourt(nom: string): string {
  const propre = nom.trim();
  const mots = propre.replace(COORDS, "").split(",")[0].trim().split(/\s+/);
  const debut = mots.findIndex((m) => !NUMERO.test(m));
  return debut === -1 ? propre : mots.slice(debut).join(" ");
}

/** Ville d'une précision Photon (« 75001 Paris, Île-de-France, France ») : premier élément, sans code postal. */
export function villeDe(detail: string): string {
  const mots = detail.split(",")[0].trim().split(/\s+/);
  const debut = mots.findIndex((m) => !/\d/.test(m));
  return debut === -1 ? "" : mots.slice(debut).join(" ");
}

/** Ce qu'il faut savoir d'une étape pour la nommer (voir Etape, écran carte). */
export type EtapeNommee = { nom: string; genre: "position" | "adresse" | "lieu" | "carte"; detail?: string };

/**
 * Nom court d'une étape, ou null si elle n'a pas de nom de lieu (position GPS, point touché sur la carte).
 * Adresse Photon : son nom (lieu, « Sossusvlei »), ou sa ville si ce nom est une adresse de rue (« 12 Rue X »).
 */
export function nomCourtEtape(etape: EtapeNommee): string | null {
  if (etape.genre === "position" || etape.genre === "carte") return null;
  if (etape.genre === "adresse" && commenceParChiffre(etape.nom.trim())) {
    return villeDe(etape.detail ?? "") || nomCourt(etape.nom);
  }
  return nomCourt(etape.nom);
}

const DATE = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long" });

/**
 * Nom proposé à l'enregistrement : « Swakopmund → Sossusvlei » ; « Vers Sossusvlei » si seul l'arrivée a un nom
 * (départ « Ma position », le cas ordinaire) ; sinon « Trajet du 4 décembre ». Borné à la longueur acceptée.
 */
export function nomParDefaut(depart: EtapeNommee, arrivee: EtapeNommee, maintenant: Date): string {
  const a = nomCourtEtape(depart);
  const b = nomCourtEtape(arrivee);
  let nom = `Trajet du ${DATE.format(maintenant)}`;
  if (a && b) nom = `${a}${FLECHE}${b}`;
  else if (b) nom = `Vers ${b}`;
  return nom.slice(0, MAX_LONGUEUR_NOM);
}

/** Titre d'une carte de l'historique et, s'il a été raccourci, le nom complet en sous-titre. */
export type Titre = { titre: string; detail: string | null };

/**
 * Titre lisible d'un nom enregistré. Un nom qui ressemble à une adresse brute est raccourci :
 * - « De 12 Rue X, Windhoek à Sossusvlei, Hardap » (ancien nom proposé, long) devient « Rue X → Sossusvlei » ;
 * - « 12 Rue X, 75001 Paris » devient « Rue X ».
 * Le nom complet passe alors en sous-titre. Un nom choisi à la main et court reste tel quel.
 */
export function titreTrajet(nom: string): Titre {
  const propre = nom.trim();
  const separateur = propre.lastIndexOf(" à ");
  if (propre.startsWith("De ") && separateur > 3) {
    const de = propre.slice(3, separateur);
    const vers = propre.slice(separateur + 3);
    if (propre.length > TITRE_LONG || commenceParChiffre(de) || commenceParChiffre(vers)) {
      return { titre: `${nomCourt(de)}${FLECHE}${nomCourt(vers)}`, detail: propre };
    }
  }
  if (commenceParChiffre(propre)) return { titre: nomCourt(propre), detail: propre };
  return { titre: propre, detail: null };
}
