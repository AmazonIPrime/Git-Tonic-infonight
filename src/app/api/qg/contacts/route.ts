import { remplacerContacts } from "@/lib/data/qg";
import { validerContacts } from "@/lib/domain/qg-validation";
import { formeInvalide, lireCorpsJson } from "../corps";

/** PUT /api/qg/contacts : liste complète des contacts d'urgence du téléphone (0 à 10), qui remplace la précédente. */
export async function PUT(request: Request) {
  const lu = await lireCorpsJson(request);
  if (!lu.ok) return lu.reponse;
  const contacts = validerContacts(lu.corps);
  if (contacts === null) return formeInvalide();
  remplacerContacts(contacts, new Date());
  return Response.json({ ok: true });
}
