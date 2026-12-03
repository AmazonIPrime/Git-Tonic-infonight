"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { ajouterEquipement, supprimerEquipement } from "@/lib/data/sortie";
import { lireSortie, validerEquipement } from "@/lib/domain/sortie";

/** La page à réafficher : la sortie choisie est conservée. */
function adresse(formData: FormData, erreur: boolean): string {
  const sortie = lireSortie(formData.get("heures"), formData.get("difficulte"));
  const parametres = new URLSearchParams(sortie ? { heures: String(sortie.heures), difficulte: sortie.difficulte } : {});
  if (erreur) parametres.set("erreur", "saisie");
  const requete = parametres.toString();
  return requete ? `/sortie?${requete}` : "/sortie";
}

export async function ajouter(formData: FormData) {
  const equipement = validerEquipement(Object.fromEntries(formData));
  if (!equipement) redirect(adresse(formData, true));
  ajouterEquipement(equipement);
  // Après une saisie refusée, on quitte l'adresse qui porte le message d'erreur.
  if (formData.get("apresErreur")) redirect(adresse(formData, false));
  refresh();
}

export async function supprimer(formData: FormData) {
  const id = Number(formData.get("id"));
  if (Number.isInteger(id) && id > 0) supprimerEquipement(id);
  refresh();
}
