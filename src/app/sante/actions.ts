"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { enregistrerConstantes } from "@/lib/data/sante";
import { lirePosition } from "@/lib/domain/cockpit";
import { validerConstantes } from "@/lib/domain/sante";

/** Revient sur /sante en gardant la position saisie ; le message d'erreur n'apparaît qu'en cas d'échec. */
function retour(formData: FormData, erreur: boolean): string {
  const position = lirePosition(formData.get("lat"), formData.get("lon"));
  const params = new URLSearchParams(position ? { lat: String(position.lat), lon: String(position.lon) } : {});
  if (erreur) params.set("erreur", "saisie");
  const requete = params.toString();
  return requete ? `/sante?${requete}` : "/sante";
}

export async function enregistrer(formData: FormData) {
  const constantes = validerConstantes({
    frequenceCardiaque: formData.get("frequenceCardiaque"),
    eauLitres: formData.get("eauLitres"),
    symptomes: formData.getAll("symptomes"),
  });
  if (constantes) {
    enregistrerConstantes(constantes, new Date().toISOString());
    refresh();
  }
  redirect(retour(formData, !constantes));
}
