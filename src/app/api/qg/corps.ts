import { BORNES_ENVOI } from "@/lib/domain/qg-contrat";

/** Corps JSON lu, ou réponse d'erreur déjà prête (413 trop gros, 400 illisible). */
export type CorpsLu = { ok: true; corps: unknown } | { ok: false; reponse: Response };

function tropGros(): CorpsLu {
  return { ok: false, reponse: Response.json({ erreur: "Envoi trop volumineux." }, { status: 413 }) };
}

/**
 * Lit le corps JSON d'un envoi du téléphone, borné à BORNES_ENVOI.corpsMaxOctets : refusé dès l'en-tête Content-Length
 * annoncé trop grand, puis sur la taille réelle en octets (un en-tête peut mentir ou manquer).
 */
export async function lireCorpsJson(request: Request): Promise<CorpsLu> {
  const annonce = Number(request.headers.get("content-length") ?? "0");
  if (annonce > BORNES_ENVOI.corpsMaxOctets) return tropGros();
  const texte = await request.text();
  if (new TextEncoder().encode(texte).length > BORNES_ENVOI.corpsMaxOctets) return tropGros();
  try {
    return { ok: true, corps: JSON.parse(texte) as unknown };
  } catch {
    return { ok: false, reponse: Response.json({ erreur: "Corps JSON illisible." }, { status: 400 }) };
  }
}

/** Enveloppe invalide (pas d'objet, liste vide ou trop longue) : rien n'est enregistré. */
export function formeInvalide(): Response {
  return Response.json({ erreur: "Envoi mal formé." }, { status: 400 });
}
