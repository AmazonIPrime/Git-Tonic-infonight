"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { enregistrerConstantes } from "@/lib/data/sante";
import { acquitterAlerte, enregistrerSignalement } from "@/lib/data/sante-robots";
import { lirePosition } from "@/lib/domain/cockpit";
import { validerConstantes } from "@/lib/domain/sante";
import { lireIdentifiant, validerSignalement } from "@/lib/domain/sante-robots";

/**
 * Revient sur /sante en gardant la position saisie ; le code d'erreur n'apparaît qu'en cas d'échec.
 * L'ancre ramène l'explorateur au bloc qu'il vient d'utiliser.
 */
function retour(formData: FormData, erreur: string | null, ancre = ""): string {
  const position = lirePosition(formData.get("lat"), formData.get("lon"));
  const params = new URLSearchParams(position ? { lat: String(position.lat), lon: String(position.lon) } : {});
  if (erreur) params.set("erreur", erreur);
  const requete = params.toString();
  return (requete ? `/sante?${requete}` : "/sante") + ancre;
}

export async function enregistrer(formData: FormData) {
  const constantes = validerConstantes({
    frequenceCardiaque: formData.get("frequenceCardiaque"),
    eauLitres: formData.get("eauLitres"),
    symptomes: formData.getAll("symptomes"),
    sourcePouls: formData.get("sourcePouls"),
  });
  if (constantes) {
    enregistrerConstantes(constantes, new Date().toISOString());
    refresh();
  }
  redirect(retour(formData, constantes ? null : "saisie"));
}

/** Signalement d'un robot, lu par l'explorateur sur son écran ou à la radio. Horodatage serveur. */
export async function signaler(formData: FormData) {
  const champs = ["robot", "type", "zone", "gravite", "etat", "batterie", "remarque"] as const;
  const signalement = validerSignalement(Object.fromEntries(champs.map((c) => [c, formData.get(c)])) as Record<(typeof champs)[number], unknown>);
  if (signalement) {
    enregistrerSignalement(signalement, new Date().toISOString());
    refresh();
  }
  redirect(retour(formData, signalement ? null : "robot", "#robots"));
}

/** Bouton « Traité » : l'alerte passe dans l'historique avec l'heure d'acquittement. */
export async function traiter(formData: FormData) {
  const id = lireIdentifiant(formData.get("id"));
  if (id !== null && acquitterAlerte(id, new Date().toISOString())) refresh();
  redirect(retour(formData, null, "#robots"));
}
