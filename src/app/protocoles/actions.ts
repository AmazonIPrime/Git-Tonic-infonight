"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { ajouterProtocole, enregistrerExecution, lireProtocole, supprimerProtocole } from "@/lib/data/protocoles";
import { conformiteGlobale, lireIdentifiant, validerExecution, validerProtocole } from "@/lib/domain/protocoles";

export async function creer(formData: FormData) {
  const protocole = validerProtocole(Object.fromEntries(formData));
  if (!protocole) redirect("/protocoles?erreur=saisie");
  ajouterProtocole(protocole, new Date().toISOString());
  refresh();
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
}

export async function supprimer(formData: FormData) {
  const id = lireIdentifiant(formData.get("protocole"));
  if (id !== null) supprimerProtocole(id);
  redirect("/protocoles");
}
