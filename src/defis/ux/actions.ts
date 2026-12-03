"use server";

import { refresh } from "next/cache";
import { lireSortie } from "@/lib/domain/sortie";
import { choisirCarte } from "./cotes";
import { enregistrerReponse, prendreCarte, reposerCarte } from "./donnees";
import { lireTable } from "./table";

const REPONSES: ReadonlyMap<unknown, boolean> = new Map([
  ["conforme", false],
  ["probleme", true],
]);

function table(formData: FormData) {
  return lireTable(lireSortie(formData.get("heures"), formData.get("difficulte")));
}

/** Tire une carte, sauf s'il y en a déjà une en main : on ne retire pas au sort en réappuyant. */
export async function tirer(formData: FormData) {
  const { enMain, enAttente, pioche, historique } = table(formData);
  const choix = enMain || enAttente ? null : choisirCarte(pioche, historique);
  if (choix) prendreCarte(choix.cle);
  refresh();
}

/** Seule la carte réellement en main peut recevoir une réponse. */
export async function repondre(formData: FormData) {
  const probleme = REPONSES.get(formData.get("resultat"));
  const { enMain } = table(formData);
  if (probleme !== undefined && enMain && enMain.numero === Number(formData.get("numero"))) {
    enregistrerReponse(enMain.numero, enMain.carte, probleme);
  }
  refresh();
}

/** Repose la carte sans répondre : ni jeton, ni apprentissage. */
export async function reposer() {
  reposerCarte();
  refresh();
}
