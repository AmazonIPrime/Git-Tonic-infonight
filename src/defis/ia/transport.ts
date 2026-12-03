/** Transport « Streamable HTTP » sans état : une requête POST, une réponse JSON, ni session ni flux SSE. */
import { creerProtocole, erreurRpc, VERSIONS } from "./protocole";
import { jetonConfigure, origineAcceptee, porteLeJeton } from "./securite";

export const TAILLE_MAX_OCTETS = 16 * 1024;

const traiter = creerProtocole();

function refus(statut: number, code: number, message: string, entetes?: HeadersInit): Response {
  return Response.json(erreurRpc(null, code, message), { status: statut, headers: entetes });
}

/** Contrôles communs à toutes les méthodes HTTP : renvoie le jeton, ou la réponse de refus. */
function controler(requete: Request): { jeton: string } | Response {
  if (!origineAcceptee(requete.headers.get("origin"))) return refus(403, -32600, "Origine refusée.");
  const jeton = jetonConfigure();
  if (!jeton) return refus(503, -32600, "Serveur MCP désactivé : MCP_TOKEN n'est pas configuré.");
  if (!porteLeJeton(requete.headers.get("authorization"), jeton)) {
    return refus(401, -32600, "Jeton absent ou invalide.", { "WWW-Authenticate": "Bearer" });
  }
  const version = requete.headers.get("mcp-protocol-version");
  if (version !== null && !VERSIONS.includes(version)) {
    return refus(400, -32600, `Version du protocole non prise en charge. Versions : ${VERSIONS.join(", ")}.`);
  }
  return { jeton };
}

/** Lit le corps sans jamais dépasser la taille maximale ; null s'il est trop gros. */
async function lireCorps(requete: Request): Promise<string | null> {
  const lecteur = requete.body?.getReader();
  const morceaux: Uint8Array[] = [];
  let taille = 0;
  let lu = await lecteur?.read();
  while (lu && !lu.done) {
    taille += lu.value.byteLength;
    if (taille > TAILLE_MAX_OCTETS) {
      await lecteur?.cancel();
      return null;
    }
    morceaux.push(lu.value);
    lu = await lecteur?.read();
  }
  return Buffer.concat(morceaux).toString("utf8");
}

function analyser(texte: string): { message: unknown } | null {
  try {
    return { message: JSON.parse(texte) };
  } catch {
    return null;
  }
}

export async function recevoir(requete: Request): Promise<Response> {
  const controle = controler(requete);
  if (controle instanceof Response) return controle;
  const type = requete.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (type !== "application/json") return refus(415, -32600, "Content-Type attendu : application/json.");
  const texte = await lireCorps(requete);
  if (texte === null) return refus(413, -32600, "Message trop volumineux.");
  const analyse = analyser(texte);
  if (!analyse) return refus(400, -32700, "JSON illisible.");
  const reponse = await traiter(analyse.message, controle);
  if (!reponse) return new Response(null, { status: 202 });
  const invalide = "error" in reponse && reponse.id === null;
  return Response.json(reponse, { status: invalide ? 400 : 200 });
}

/** GET (flux SSE) et DELETE (fin de session) ne sont pas proposés. */
export function refuserMethode(requete: Request): Response {
  const controle = controler(requete);
  if (controle instanceof Response) return controle;
  return refus(405, -32600, "Seule la méthode POST est proposée.", { Allow: "POST" });
}
