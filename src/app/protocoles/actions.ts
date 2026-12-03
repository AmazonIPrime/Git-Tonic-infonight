"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { ajouterProtocole, enregistrerExecution, lireProtocole, supprimerProtocole } from "@/lib/data/protocoles";
import { conformiteGlobale, lireIdentifiant, validerExecution, validerProtocole } from "@/lib/domain/protocoles";

/** Après une réussite, on revient sur une URL propre : plus de message d'erreur, rien à renvoyer par erreur. */
export async function creer(formData: FormData) {
  const saisie = validerProtocole(Object.fromEntries(formData));
  if ("erreur" in saisie) redirect(`/protocoles?erreur=${saisie.erreur}`);
  ajouterProtocole(saisie.protocole, new Date().toISOString());
  refresh();
  redirect("/protocoles");
}

export async function executer(formData: FormData) {
  const id = lireIdentifiant(formData.get("protocole"));
  const protocole = id === null ? null : lireProtocole(id);
  if (!protocole) redirect("/protocoles");
  const resultats = validerExecution(Object.fromEntries(formData), protocole.etapes.length);
  if (!resultats) redirect(`/protocoles?protocole=${protocole.id}&erreur=execution`);
  enregistrerExecution({
    protocoleId: protocole.id,
    date: new Date().toISOString(),
    conforme: conformiteGlobale(resultats),
    resultats: resultats.map((r, rang) => ({ ...r, etapeId: protocole.etapes[rang].id })),
  });
  refresh();
  redirect(`/protocoles?protocole=${protocole.id}`);
}

export async function supprimer(formData: FormData) {
  const id = lireIdentifiant(formData.get("protocole"));
  if (id !== null) supprimerProtocole(id);
  redirect("/protocoles");
}
