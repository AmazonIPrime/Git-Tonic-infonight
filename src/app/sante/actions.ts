"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { enregistrerConstantes } from "@/lib/data/sante";
import { validerConstantes } from "@/lib/domain/sante";

export async function enregistrer(formData: FormData) {
  const constantes = validerConstantes({
    frequenceCardiaque: formData.get("frequenceCardiaque"),
    eauLitres: formData.get("eauLitres"),
    symptomes: formData.getAll("symptomes"),
  });
  if (!constantes) redirect("/sante?erreur=saisie");
  enregistrerConstantes(constantes, new Date().toISOString());
  refresh();
}
