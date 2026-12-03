"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { ajouterEquipement, supprimerEquipement } from "@/lib/data/sortie";
import { validerEquipement } from "@/lib/domain/sortie";

export async function ajouter(formData: FormData) {
  const equipement = validerEquipement(Object.fromEntries(formData));
  if (!equipement) redirect("/sortie?erreur=saisie");
  ajouterEquipement(equipement);
  refresh();
}

export async function supprimer(formData: FormData) {
  const id = Number(formData.get("id"));
  if (Number.isInteger(id) && id > 0) supprimerEquipement(id);
  refresh();
}
