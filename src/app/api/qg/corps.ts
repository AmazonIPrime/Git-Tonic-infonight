import { BORNES_ENVOI } from "@/lib/domain/qg-contrat";

/** Corps JSON lu, ou réponse d'erreur déjà prête (403 autre origine, 413 trop gros, 415 pas du JSON, 400 illisible). */
export type CorpsLu = { ok: true; corps: unknown } | { ok: false; reponse: Response };

function erreur(message: string, status: number): CorpsLu {
  return { ok: false, reponse: Response.json({ erreur: message }, { status }) };
}

/** Hôtes que le navigateur a pu viser : l'URL vue par le serveur et, derrière un relais, l'hôte d'origine transmis. */
function hotesDuSite(request: Request): Set<string> {
  const hotes = new Set<string>([new URL(request.url).host]);
  for (const nom of ["host", "x-forwarded-host"]) {
    const valeur = request.headers.get(nom);
    if (valeur) hotes.add(valeur);
  }
  return hotes;
}

/** Un envoi venu d'une page d'un autre site (Origin ou Sec-Fetch-Site) est refusé : les Server Actions avaient cette protection. */
function autreOrigine(request: Request): boolean {
  if (request.headers.get("sec-fetch-site") === "cross-site") return true;
  const origine = request.headers.get("origin");
  if (origine === null) return false;
  try {
    return !hotesDuSite(request).has(new URL(origine).host);
  } catch {
    return true;
  }
}

/** Lit le flux en comptant les octets et l'annule dès que la borne est dépassée ; null = trop gros. */
async function lireBorne(request: Request): Promise<string | null> {
  if (request.body === null) return "";
  const lecteur = request.body.getReader();
  const decodeur = new TextDecoder();
  let texte = "";
  let total = 0;
  for (;;) {
    const { done, value } = await lecteur.read();
    if (done) return texte + decodeur.decode();
    total += value.byteLength;
    if (total > BORNES_ENVOI.corpsMaxOctets) {
      await lecteur.cancel();
      return null;
    }
    texte += decodeur.decode(value, { stream: true });
  }
}

/**
 * Lit le corps JSON d'un envoi du téléphone. Refusé : autre origine (403), Content-Type différent de application/json
 * (415 : un POST « simple » d'un site tiers ne passerait pas la vérification CORS préalable), puis plus de
 * BORNES_ENVOI.corpsMaxOctets (413) : d'abord sur l'en-tête Content-Length, puis en comptant les octets au fil du flux,
 * qui est coupé à la borne (un envoi sans Content-Length ne se charge jamais en entier en mémoire).
 */
export async function lireCorpsJson(request: Request): Promise<CorpsLu> {
  if (autreOrigine(request)) return erreur("Origine refusée.", 403);
  const type = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (type !== "application/json") return erreur("Content-Type application/json attendu.", 415);
  const annonce = Number(request.headers.get("content-length") ?? "0");
  if (annonce > BORNES_ENVOI.corpsMaxOctets) return erreur("Envoi trop volumineux.", 413);
  const texte = await lireBorne(request);
  if (texte === null) return erreur("Envoi trop volumineux.", 413);
  try {
    return { ok: true, corps: JSON.parse(texte) as unknown };
  } catch {
    return erreur("Corps JSON illisible.", 400);
  }
}

/** Enveloppe invalide (pas d'objet, liste vide ou trop longue) : rien n'est enregistré. */
export function formeInvalide(): Response {
  return Response.json({ erreur: "Envoi mal formé." }, { status: 400 });
}
