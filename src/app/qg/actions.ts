"use server";

import { refresh } from "next/cache";
import {
  acquitter,
  cloreEvenement,
  dateDernierMouvement,
  enregistrerEvenements,
  enregistrerRelanceSiNouvelle,
  enregistrerSigneVie,
  enregistrerTest,
} from "@/lib/data/qg";
import { mouvementAEnregistrer, validerIntensite, validerTest } from "@/lib/domain/qg";
import type { TypeEvenement } from "@/lib/domain/qg-contrat";
import { validerCle, validerEvenement, validerOperateur } from "@/lib/domain/qg-validation";

/**
 * Server Actions du QG. Le téléphone de l'explorateur passe par les routes /api/qg/* (sa file hors ligne survit aux
 * déploiements, pas les identifiants d'action) ; ces actions sont de fines enveloppes sur les mêmes fonctions.
 */

/** Check-in manuel « Je vais bien » : signe de vie, et clôt les chutes restées sans réponse avant lui. */
export async function signalerBienEtre() {
  enregistrerEvenements([{ id: crypto.randomUUID(), type: "checkin", date: new Date().toISOString(), position: null }], new Date());
  refresh();
}

/** Résultat d'un test de vigilance : le serveur recalcule médiane et niveau, il ne croit pas le téléphone. */
export async function envoyerTestVigilance(temps: unknown, fauxDeparts: unknown): Promise<boolean> {
  const resultat = validerTest(temps, fauxDeparts);
  if (!resultat) return false;
  enregistrerTest(resultat, new Date());
  refresh();
  return true;
}

/**
 * Relevé d'activité réel du capteur de mouvement. Vrai si le QG a un mouvement récent :
 * enregistré maintenant, ou ignoré parce qu'un autre date de moins de ECART_RELEVES_MOUVEMENT_MS.
 */
export async function signalerMouvement(intensite: unknown): Promise<boolean> {
  const valeur = validerIntensite(intensite);
  if (valeur === null) return false;
  const dernier = dateDernierMouvement();
  const maintenant = new Date();
  if (!mouvementAEnregistrer(valeur, dernier === null ? null : Date.parse(dernier), maintenant.getTime())) return true;
  enregistrerSigneVie("mouvement", valeur, maintenant);
  refresh();
  return true;
}

/**
 * Le téléphone de l'explorateur n'a pas eu de réponse à « Tout va bien ? » : le QG passe en ALERTE.
 * Un renvoi (réponse réseau perdue, nouvel essai) n'ajoute pas de ligne tant qu'aucun check-in ni test n'a suivi.
 */
export async function signalerRelanceSansReponse() {
  enregistrerRelanceSiNouvelle(new Date());
  refresh();
}

/** Événement du téléphone (sans type : il est imposé par l'action), validé comme par la route. Vrai si accepté. */
async function enregistrerEvenementForce(entree: unknown, type: TypeEvenement): Promise<boolean> {
  if (typeof entree !== "object" || entree === null) return false;
  const recu = new Date();
  const evenement = validerEvenement({ ...entree, type }, recu);
  if (evenement === null) return false;
  enregistrerEvenements([evenement], recu);
  refresh();
  return true;
}

/** SOS de l'explorateur (id client, date d'origine, position). */
export async function declencherSos(entree: unknown): Promise<boolean> {
  return enregistrerEvenementForce(entree, "sos");
}

/** Fausse alerte : clôt le SOS visé (`cible`), ou tous les SOS ouverts. */
export async function annulerSos(entree: unknown): Promise<boolean> {
  return enregistrerEvenementForce(entree, "sos_annule");
}

/** Chute détectée, restée 30 s sans réponse à « Tu es tombé ? ». */
export async function signalerChute(entree: unknown): Promise<boolean> {
  return enregistrerEvenementForce(entree, "chute");
}

/** Chute détectée, l'explorateur a répondu « Je vais bien » à temps (journal seulement). */
export async function annulerChute(entree: unknown): Promise<boolean> {
  return enregistrerEvenementForce(entree, "chute_annulee");
}

/** QG : « Pris en charge » sur un constat d'alerte. Le nom de l'opérateur est un libellé déclaratif. */
export async function acquitterAlerteQg(cle: unknown, par: unknown): Promise<boolean> {
  const cleValide = validerCle(cle);
  const operateur = validerOperateur(par);
  if (cleValide === null || operateur === null) return false;
  acquitter(cleValide, operateur, new Date());
  refresh();
  return true;
}

/** QG : clôt un SOS ou une chute encore ouverts. Faux si l'événement n'existe pas ou est déjà clos. */
export async function cloreEvenementQg(id: unknown, par: unknown): Promise<boolean> {
  const operateur = validerOperateur(par);
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id <= 0 || operateur === null) return false;
  const clos = cloreEvenement(id, operateur, new Date());
  if (clos) refresh();
  return clos;
}
