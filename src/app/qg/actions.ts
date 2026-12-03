"use server";

import { refresh } from "next/cache";
import {
  dateDernierMouvement,
  derniersSignesParType,
  enregistrerRelance,
  enregistrerSigneVie,
  enregistrerTest,
  listerRelances,
  listerTests,
} from "@/lib/data/qg";
import { mouvementAEnregistrer, relanceSansReponseEnCours, validerIntensite, validerTest } from "@/lib/domain/qg";

/** Check-in manuel « Je vais bien ». */
export async function signalerBienEtre() {
  enregistrerSigneVie("checkin", null, new Date());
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
  if (relanceSansReponseEnCours(listerTests(1), derniersSignesParType(), listerRelances(1)) === null) {
    enregistrerRelance(new Date());
  }
  refresh();
}
