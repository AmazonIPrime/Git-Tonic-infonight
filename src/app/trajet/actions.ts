"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { recupererAltitudes } from "@/lib/data/elevation";
import { ajouterLieu, enregistrerTrajet, supprimerLieu, supprimerTrajet, TYPES_LIEU, type TypeLieu } from "@/lib/data/trajet";
import { lireEtapes, type Etape } from "@/lib/domain/etapes";
import { estPointGps, lireNom, lirePointsSaisis } from "@/lib/domain/trajet";

function lireId(formData: FormData): number | null {
  const id = Number(formData.get("id"));
  return Number.isInteger(id) && id > 0 ? id : null;
}

/**
 * Étapes du formulaire (champ caché « etapes », format d'URL « lat,lon,nom|… » de serialiserEtapes) : aucune si le
 * champ est absent (trajet tracé à la main), null si une seule est invalide (on refuse plutôt que d'en perdre une).
 */
function lireEtapesSaisies(valeur: FormDataEntryValue | null): Etape[] | null {
  if (valeur === null) return [];
  return typeof valeur === "string" ? lireEtapes(valeur) : null;
}

/** Enregistre le trajet tracé et ses étapes, avec les altitudes réelles (null si l'API ne répond pas). */
export async function enregistrer(formData: FormData) {
  const nom = lireNom(formData.get("nom"));
  const points = lirePointsSaisis(formData.get("points"));
  const etapes = lireEtapesSaisies(formData.get("etapes"));
  if (!nom || !points || !etapes) redirect("/trajet?erreur=trajet");
  const altitudes = await recupererAltitudes(points);
  enregistrerTrajet(
    nom,
    points.map((p, i) => ({ ...p, altitude: altitudes[i] ?? null })),
    etapes,
  );
  refresh();
}

export async function ajouterUnLieu(formData: FormData) {
  const nom = lireNom(formData.get("nom"));
  const type = formData.get("type");
  const point = { lat: Number(formData.get("lat")), lon: Number(formData.get("lon")) };
  if (!nom || !TYPES_LIEU.includes(type as TypeLieu) || !estPointGps(point)) redirect("/trajet?erreur=lieu");
  ajouterLieu({ nom, type: type as TypeLieu, ...point });
  refresh();
}

export async function supprimerUnTrajet(formData: FormData) {
  const id = lireId(formData);
  if (id) supprimerTrajet(id);
  refresh();
}

export async function supprimerUnLieu(formData: FormData) {
  const id = lireId(formData);
  if (id) supprimerLieu(id);
  refresh();
}
