"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import {
  ajouterProtocole,
  archiverProtocole,
  enregistrerExecution,
  lireProtocole,
  modifierProtocole,
  supprimerProtocole,
} from "@/lib/data/protocoles";
import {
  conformiteGlobale,
  lireIdentifiant,
  lireValeursSaisie,
  validerExecution,
  validerProtocole,
  valeursDe,
  type ErreurSaisie,
  type EtatSaisie,
} from "@/lib/domain/protocoles";

/** Refus : la raison et le texte tapé, pour réafficher le formulaire tel quel (useActionState). */
function refus(erreur: ErreurSaisie, saisie: Record<string, unknown>): EtatSaisie {
  return { erreur, valeurs: lireValeursSaisie(saisie) };
}

/** Après une réussite, on revient sur une URL propre : rien à renvoyer par erreur. */
export async function creer(_etat: EtatSaisie, formData: FormData): Promise<EtatSaisie> {
  const saisie = Object.fromEntries(formData);
  const resultat = validerProtocole(saisie);
  if ("erreur" in resultat) return refus(resultat.erreur, saisie);
  ajouterProtocole(resultat.protocole, new Date().toISOString());
  refresh();
  redirect("/protocoles");
}

/**
 * Réussite : on reste sur le protocole, le formulaire reprend les valeurs enregistrées (erreur null).
 * Protocole introuvable ou archivé : rien n'est modifié, retour sur sa page qui dit pourquoi.
 */
export async function modifier(_etat: EtatSaisie, formData: FormData): Promise<EtatSaisie> {
  const id = lireIdentifiant(formData.get("protocole"));
  const saisie = Object.fromEntries(formData);
  const resultat = validerProtocole(saisie);
  if ("erreur" in resultat) return refus(resultat.erreur, saisie);
  if (id === null) redirect("/protocoles");
  if (!modifierProtocole(id, resultat.protocole)) redirect(`/protocoles?protocole=${id}`);
  refresh();
  return { erreur: null, valeurs: valeursDe(resultat.protocole) };
}

export async function executer(formData: FormData) {
  const id = lireIdentifiant(formData.get("protocole"));
  const protocole = id === null ? null : lireProtocole(id);
  if (!protocole) redirect("/protocoles");
  if (protocole.archive) redirect(`/protocoles?protocole=${protocole.id}`);
  const execution = validerExecution(
    Object.fromEntries(formData),
    protocole.etapes.map((e) => e.id),
  );
  if ("erreur" in execution) redirect(`/protocoles?protocole=${protocole.id}&erreur=${execution.erreur}`);
  const { resultats } = execution;
  enregistrerExecution({ protocoleId: protocole.id, date: new Date().toISOString(), conforme: conformiteGlobale(resultats), resultats });
  refresh();
  redirect(`/protocoles?protocole=${protocole.id}`);
}

/** archive = « oui » : range le protocole et revient à la liste ; sinon le remet en service et reste dessus. */
export async function archiver(formData: FormData) {
  const id = lireIdentifiant(formData.get("protocole"));
  const archive = formData.get("archive") === "oui";
  if (id === null) redirect("/protocoles");
  archiverProtocole(id, archive);
  refresh();
  redirect(archive ? "/protocoles" : `/protocoles?protocole=${id}`);
}

export async function supprimer(formData: FormData) {
  const id = lireIdentifiant(formData.get("protocole"));
  if (id !== null) supprimerProtocole(id);
  redirect("/protocoles");
}
