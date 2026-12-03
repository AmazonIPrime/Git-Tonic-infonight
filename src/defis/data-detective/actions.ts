"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { lireSortie } from "@/lib/domain/sortie";
import { appliquerDecision } from "./decisions";
import { lireDecision } from "./doublons";

export async function decider(formData: FormData) {
  const saisie = Object.fromEntries(formData);
  const sortie = lireSortie(saisie.heures, saisie.difficulte);
  const demande = lireDecision(saisie);
  const enregistree = demande !== null && appliquerDecision(demande, sortie);
  const adresse = new URLSearchParams(sortie ? { heures: String(sortie.heures), difficulte: sortie.difficulte } : {});
  if (!enregistree) adresse.set("controle", "refuse");
  // Après un refus, une décision acceptée doit aussi effacer le message de la page.
  if (!enregistree || saisie.refus === "oui") redirect(`/sortie?${adresse}`);
  refresh();
}
