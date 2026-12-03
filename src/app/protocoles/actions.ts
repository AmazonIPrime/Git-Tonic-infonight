"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { ajouterProtocole } from "@/lib/data/protocoles";
import { validerProtocole } from "@/lib/domain/protocoles";

export async function creer(formData: FormData) {
  const protocole = validerProtocole(Object.fromEntries(formData));
  if (!protocole) redirect("/protocoles?erreur=saisie");
  ajouterProtocole(protocole);
  refresh();
}
