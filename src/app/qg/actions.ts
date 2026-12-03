"use server";

import { refresh } from "next/cache";
import { enregistrerSigneVie, enregistrerTest } from "@/lib/data/qg";
import { validerIntensite, validerTest } from "@/lib/domain/qg";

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

/** Relevé d'activité réel du capteur de mouvement (déjà espacé côté téléphone). */
export async function signalerMouvement(intensite: unknown): Promise<boolean> {
  const valeur = validerIntensite(intensite);
  if (valeur === null) return false;
  enregistrerSigneVie("mouvement", valeur, new Date());
  refresh();
  return true;
}
